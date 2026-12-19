-- PetLive: diário de saúde do pet. Um registro por pet e por dia, com o que o
-- tutor observou (humor, apetite, energia, água, sono, fezes, urina, coceira,
-- mobilidade e sintomas). Todos os campos são opcionais: o registro rápido
-- guarda só o que foi marcado. Quem divide a guarda lê e escreve o mesmo
-- registro do dia; `criado_por` e `atualizado_por` dizem quem mexeu.
-- O diário organiza observações do tutor: não faz diagnóstico (BUSINESS.md 5.7).

create table public.diario_saude (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  data date not null default current_date,
  humor text check (humor in ('feliz', 'normal', 'triste', 'irritado')),
  apetite text check (apetite in ('normal', 'reduzido', 'aumentado', 'nao_comeu')),
  energia text check (energia in ('baixa', 'normal', 'alta')),
  agua text check (agua in ('menos', 'normal', 'mais')),
  sono text check (sono in ('ruim', 'normal', 'bom')),
  sono_horas numeric(3, 1) check (sono_horas between 0 and 24),
  fezes text check (fezes in ('normal', 'mole', 'diarreia', 'ressecada', 'nao_fez')),
  fezes_vezes smallint check (fezes_vezes between 0 and 20),
  urina text check (urina in ('normal', 'menos', 'mais', 'alterada')),
  coceira smallint check (coceira between 0 and 10),
  mobilidade text check (mobilidade in ('normal', 'dificuldade')),
  sintomas text[] not null default '{}',
  observacao text check (char_length(observacao) <= 500),
  foto_path text,
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  atualizado_por uuid references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint diario_saude_um_por_dia unique (pet_id, data),
  -- Um dia de folga cobre o fuso de quem registra perto da meia-noite.
  constraint diario_saude_sem_futuro check (data <= (criado_em at time zone 'UTC')::date + 1),
  constraint diario_saude_sintomas check (
    cardinality(sintomas) <= 12
    and array_position(sintomas, null) is null
  ),
  -- Registro vazio não entra: pelo menos um indicador, sintoma ou anotação.
  constraint diario_saude_nao_vazio check (
    num_nonnulls(humor, apetite, energia, agua, sono, sono_horas, fezes, fezes_vezes, urina, coceira, mobilidade, observacao, foto_path) > 0
    or cardinality(sintomas) > 0
  )
);
create index diario_saude_pet on public.diario_saude (pet_id, data desc);

/** Cada sintoma é um texto curto; a lista inteira é conferida a cada gravação. */
create or replace function public.diario_saude_conferir()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (select 1 from unnest(new.sintomas) s where char_length(btrim(s)) = 0 or char_length(s) > 40) then
    raise exception 'Cada sintoma deve ter de 1 a 40 caracteres.';
  end if;
  if tg_op = 'INSERT' then
    new.criado_em := now();
    new.atualizado_em := now();
    new.atualizado_por := null;
  end if;
  if tg_op = 'UPDATE' then
    -- Trocar a foto só por uma da própria pasta: a leitura no storage segue
    -- esta coluna, então ela não pode apontar para o arquivo de outra pessoa.
    if new.foto_path is distinct from old.foto_path and new.foto_path is not null
       and (auth.uid() is null or new.foto_path not like auth.uid()::text || '/%') then
      raise exception 'A foto precisa estar na sua pasta.';
    end if;
    -- O registro não muda de pet nem de dia, e o autor original fica.
    new.pet_id := old.pet_id;
    new.data := old.data;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
    new.atualizado_por := auth.uid();
    new.atualizado_em := now();
  end if;
  return new;
end;
$$;
create trigger diario_saude_conferir before insert or update on public.diario_saude
  for each row execute function public.diario_saude_conferir();

alter table public.diario_saude enable row level security;
revoke all on public.diario_saude from public, anon, authenticated;
grant select, insert, update, delete on public.diario_saude to authenticated;

-- Dono do pet e quem divide a guarda (is_pet_owner cobre os dois).
create policy "diario_saude: quem cuida do pet lê" on public.diario_saude
  for select to authenticated using (public.is_pet_owner(pet_id));
create policy "diario_saude: quem cuida do pet registra" on public.diario_saude
  for insert to authenticated
  with check (
    public.is_pet_owner(pet_id)
    and (foto_path is null or foto_path like auth.uid()::text || '/%')
  );
create policy "diario_saude: quem cuida do pet corrige" on public.diario_saude
  for update to authenticated
  using (public.is_pet_owner(pet_id))
  with check (public.is_pet_owner(pet_id));
create policy "diario_saude: quem cuida do pet apaga" on public.diario_saude
  for delete to authenticated using (public.is_pet_owner(pet_id));

-- A foto fica na pasta de quem enviou (bucket privado `anexos`); as outras
-- pessoas da guarda leem pela ligação com o registro.
drop policy if exists "storage: fotos do diário de saúde para quem cuida" on storage.objects;
create policy "storage: fotos do diário de saúde para quem cuida" on storage.objects
  for select to authenticated
  using (bucket_id = 'anexos' and exists (
    select 1 from public.diario_saude d where d.foto_path = name and public.is_pet_owner(d.pet_id)));

-- Pet em somente leitura no plano atual também não recebe registros no diário.
drop trigger if exists zz_plano_limite_registro on public.diario_saude;
create trigger zz_plano_limite_registro before insert or update or delete on public.diario_saude
  for each row execute function public.plano_limitar_registro_pet();
