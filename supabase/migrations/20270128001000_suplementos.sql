-- PetLive: central de suplementação. O suplemento é uma linha de
-- `medications` com tipo = 'suplemento': assim reaproveita as doses do dia, o
-- botão Dei da notificação, o widget, o cuidador temporário e a guarda
-- compartilhada. As colunas de estoque valem para os dois tipos.
-- O app registra a dose que o veterinário indicou; não recomenda dosagem.

alter table public.medications
  add column if not exists tipo text not null default 'remedio' check (tipo in ('remedio', 'suplemento')),
  add column if not exists categoria text check (categoria in (
    'pele_pelagem', 'articulacoes', 'intestinal', 'nutricional', 'renal', 'comportamental', 'cognitiva', 'suporte')),
  add column if not exists prescrito_por text check (char_length(prescrito_por) <= 80),
  -- Estoque na unidade escolhida (cápsulas, ml, g...). Null = sem controle de estoque.
  add column if not exists estoque_unidade text check (char_length(estoque_unidade) between 1 and 20),
  add column if not exists estoque_atual numeric(9, 2) check (estoque_atual >= 0),
  add column if not exists embalagem_qtd numeric(9, 2) check (embalagem_qtd > 0),
  add column if not exists qtd_por_dose numeric(9, 2) check (qtd_por_dose > 0),
  add column if not exists custo_centavos integer check (custo_centavos >= 0),
  add column if not exists foto_path text,
  add column if not exists estoque_aviso_dias smallint not null default 7 check (estoque_aviso_dias between 1 and 60),
  add column if not exists estoque_avisado_em timestamptz;

create index if not exists medications_suplementos_idx on public.medications (pet_id) where tipo = 'suplemento';

/** Dias de estoque que restam no ritmo das doses do dia. Null sem controle de estoque. */
create or replace function public.estoque_dias(m public.medications)
returns integer
language sql
immutable
as $$
  select case
    when m.estoque_atual is null or m.qtd_por_dose is null or coalesce(cardinality(m.horarios), 0) = 0 then null
    else floor(m.estoque_atual / (m.qtd_por_dose * cardinality(m.horarios)))::integer
  end
$$;
revoke all on function public.estoque_dias(public.medications) from public, anon;
grant execute on function public.estoque_dias(public.medications) to authenticated;

/**
 * Confere a foto da embalagem e o aviso de reposição a cada gravação.
 * A leitura no storage segue `foto_path`, então ela só pode apontar para a
 * pasta de quem grava. Repor o estoque libera um novo aviso.
 */
create or replace function public.medications_conferir_estoque()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.foto_path is not null
     and (tg_op = 'INSERT' or new.foto_path is distinct from old.foto_path)
     and auth.uid() is not null
     and new.foto_path not like auth.uid()::text || '/%' then
    raise exception 'A foto precisa estar na sua pasta.';
  end if;
  if tg_op = 'INSERT' then
    new.estoque_avisado_em := null;
  elsif new.estoque_atual is null
     or (old.estoque_atual is not null and new.estoque_atual > old.estoque_atual) then
    new.estoque_avisado_em := null;
  end if;
  return new;
end;
$$;
drop trigger if exists medications_conferir_estoque on public.medications;
create trigger medications_conferir_estoque before insert or update on public.medications
  for each row execute function public.medications_conferir_estoque();

/**
 * Dose marcada como dada: baixa o estoque e, quando o que resta cobre
 * `estoque_aviso_dias` ou menos, avisa uma vez o tutor e quem divide a guarda.
 * Vale para qualquer origem da confirmação (app, notificação, widget, cuidador).
 */
create or replace function public.estoque_baixar_na_dose()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.medications;
  v_dias integer;
  v_pet public.pets;
  v_dest uuid;
  v_titulo text;
  v_corpo text;
begin
  if new.confirmada_em is null or (tg_op = 'UPDATE' and old.confirmada_em is not null) then
    return new;
  end if;

  update public.medications
     set estoque_atual = greatest(0, estoque_atual - qtd_por_dose)
   where id = new.medication_id and estoque_atual is not null and qtd_por_dose is not null
   returning * into m;
  if m.id is null then return new; end if;

  v_dias := public.estoque_dias(m);
  if v_dias is null or v_dias > m.estoque_aviso_dias or m.estoque_avisado_em is not null then
    return new;
  end if;

  update public.medications set estoque_avisado_em = now() where id = m.id;
  select * into v_pet from public.pets where id = m.pet_id;
  v_titulo := m.nome || ' de ' || v_pet.nome || case when v_dias = 0 then ' acabou' else ' está acabando' end;
  v_corpo := case
    when v_dias = 0 then 'O estoque não cobre as doses de amanhã. Toque para ver.'
    when v_dias = 1 then 'O estoque dura mais 1 dia. Toque para ver.'
    else 'O estoque dura cerca de ' || v_dias || ' dias. Toque para ver.'
  end;
  for v_dest in
    select v_pet.tutor_id
    union
    select pm.user_id from public.pet_members pm where pm.pet_id = m.pet_id
  loop
    perform public.avisar_tutor(v_dest, m.pet_id, 'sistema', v_titulo, v_corpo,
      '/pet/' || m.pet_id || case when m.tipo = 'suplemento' then '/suplementos' else '/medicamentos' end);
  end loop;
  return new;
end;
$$;
revoke all on function public.estoque_baixar_na_dose() from public, anon, authenticated;
drop trigger if exists estoque_baixar_na_dose on public.medication_doses;
create trigger estoque_baixar_na_dose after insert or update of confirmada_em on public.medication_doses
  for each row execute function public.estoque_baixar_na_dose();

-- Foto da embalagem: fica na pasta de quem enviou (bucket privado `anexos`);
-- as outras pessoas da guarda leem pela ligação com o registro.
drop policy if exists "storage: fotos de embalagem para quem cuida" on storage.objects;
create policy "storage: fotos de embalagem para quem cuida" on storage.objects
  for select to authenticated
  using (bucket_id = 'anexos' and exists (
    select 1 from public.medications m where m.foto_path = name and public.is_pet_owner(m.pet_id)));
