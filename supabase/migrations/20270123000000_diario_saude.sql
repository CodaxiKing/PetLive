-- Diário de saúde: um registro por pet e por dia (humor, apetite, energia,
-- água, sono, fezes, urina, coceira e mobilidade), com sintomas livres,
-- anotação e foto. Quem divide a guarda lê e registra junto com o titular.
-- O app organiza os registros e orienta a procurar o veterinário: não faz
-- diagnóstico nem indica tratamento.

-- ============================================================
-- Registro do dia
-- ============================================================
create table public.diario_saude (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  -- Dia do registro no fuso de quem registrou (vem do aparelho).
  data date not null,
  humor text check (humor in ('abatido', 'quieto', 'normal', 'alegre')),
  apetite text check (apetite in ('nao_comeu', 'pouco', 'normal', 'muito')),
  energia text check (energia in ('muito_baixa', 'baixa', 'normal', 'alta')),
  agua text check (agua in ('nao_bebeu', 'pouco', 'normal', 'muito')),
  sono text check (sono in ('pouco', 'normal', 'muito', 'agitado')),
  fezes text check (fezes in ('normal', 'mole', 'diarreia', 'ressecada', 'nao_fez', 'com_sangue')),
  urina text check (urina in ('normal', 'mais', 'menos', 'nao_fez', 'com_sangue')),
  coceira text check (coceira in ('nenhuma', 'leve', 'moderada', 'intensa')),
  mobilidade text check (mobilidade in ('normal', 'rigida', 'mancando', 'nao_levanta')),
  anotacao text check (char_length(anotacao) <= 500),
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  atualizado_por uuid references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint diario_saude_um_por_dia unique (pet_id, data)
);
comment on table public.diario_saude is 'Diário de saúde: registro diário por pet. Só organiza; não é diagnóstico.';

create table public.diario_sintomas (
  id uuid primary key default gen_random_uuid(),
  registro_id uuid not null references public.diario_saude (id) on delete cascade,
  pet_id uuid not null references public.pets (id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 60),
  anotacao text check (char_length(anotacao) <= 300),
  -- Bucket privado `anexos`, na pasta de quem enviou a foto.
  foto_path text,
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index diario_sintomas_registro on public.diario_sintomas (registro_id);
create index diario_sintomas_foto on public.diario_sintomas (foto_path) where foto_path is not null;
comment on table public.diario_sintomas is 'Sintomas livres de um dia do diário de saúde, com anotação e foto.';

alter table public.diario_saude enable row level security;
alter table public.diario_sintomas enable row level security;
revoke all on public.diario_saude, public.diario_sintomas from public, anon, authenticated;
-- A gravação passa pela função diario_salvar, que confere o dia e os valores.
grant select, delete on public.diario_saude to authenticated;
grant select on public.diario_sintomas to authenticated;

create policy "diario_saude: quem cuida do pet lê" on public.diario_saude
  for select to authenticated using (public.is_pet_owner(pet_id));
create policy "diario_saude: quem cuida do pet apaga" on public.diario_saude
  for delete to authenticated using (public.is_pet_owner(pet_id));
create policy "diario_sintomas: quem cuida do pet lê" on public.diario_sintomas
  for select to authenticated using (public.is_pet_owner(pet_id));

-- Fotos dos sintomas: quem cuida do pet vê, mesmo enviadas por outra pessoa.
drop policy if exists "storage: fotos do diário para quem cuida" on storage.objects;
create policy "storage: fotos do diário para quem cuida" on storage.objects
  for select to authenticated
  using (bucket_id = 'anexos' and exists (
    select 1 from public.diario_sintomas s where s.foto_path = name and public.is_pet_owner(s.pet_id)));

-- Pet somente em leitura no plano atual não recebe registros novos.
do $$ declare t text; begin
  if to_regprocedure('public.plano_limitar_registro_pet()') is not null then
    foreach t in array array['diario_saude', 'diario_sintomas'] loop
      execute format('drop trigger if exists zz_plano_limite_registro on public.%I', t);
      execute format('create trigger zz_plano_limite_registro before insert or update or delete on public.%I for each row execute function public.plano_limitar_registro_pet()', t);
    end loop;
  end if;
end $$;

-- O primeiro registro do dia aparece nas atualizações da guarda compartilhada.
alter table public.pet_activity drop constraint if exists pet_activity_tipo_check;
alter table public.pet_activity add constraint pet_activity_tipo_check
  check (tipo in ('vacina', 'vermifugo', 'peso', 'consulta', 'remedio', 'dose', 'diario'));

-- Lembrete diário opcional para preencher o diário (um por pet).
alter table public.reminders drop constraint if exists reminders_rotina_item_check;
alter table public.reminders add constraint reminders_rotina_item_check check (
  rotina_item in ('antipulgas', 'vermifugo', 'banho', 'dentes', 'aniversario',
                  'senior_consulta', 'senior_pesagem', 'senior_exames', 'diario_saude')
);

-- ============================================================
-- Alterações relevantes
-- ============================================================
-- Quantos registros seguidos, terminando no mais recente, têm o indicador
-- num dos valores pedidos. Só conta se o mais recente é de até 2 dias atrás.
create or replace function public.diario_sequencia(p_pet uuid, p_campo text, p_valores text[])
returns int
language sql
stable
set search_path = public
as $$
  with dias as (
    select d.data, to_jsonb(d) ->> p_campo as v
    from public.diario_saude d
    where d.pet_id = p_pet and d.data > current_date - 10 and to_jsonb(d) ->> p_campo is not null
  ),
  ultimo as (select max(data) as data from dias)
  select case
    when (select data from ultimo) is null or (select data from ultimo) < current_date - 2 then 0
    when not exists (select 1 from dias join ultimo on dias.data = ultimo.data where dias.v = any (p_valores)) then 0
    else (
      select count(*)::int from dias
      where v = any (p_valores)
        and data > coalesce((select max(data) from dias where not (v = any (p_valores))), date '0001-01-01')
    )
  end
$$;

-- Regras de alteração relevante. Cada indicador gera no máximo um aviso, o
-- mais sério primeiro. O texto só orienta a procurar o veterinário.
-- Os limites de dias abaixo aguardam a revisão veterinária do conteúdo.
create or replace function public.diario_alertas(p_pet uuid)
returns jsonb
language sql
stable
set search_path = public
as $$
  with regras (ordem, campo, valores, minimo, urgente, titulo) as (
    values
      (1, 'fezes', array['com_sangue'], 1, true, 'Sangue nas fezes'),
      (2, 'urina', array['com_sangue'], 1, true, 'Sangue na urina'),
      (3, 'urina', array['nao_fez'], 1, true, 'Sem urinar'),
      (4, 'mobilidade', array['nao_levanta'], 1, true, 'Não consegue se levantar'),
      (5, 'agua', array['nao_bebeu'], 1, true, 'Sem beber água'),
      (6, 'apetite', array['nao_comeu'], 2, true, 'Sem comer'),
      (7, 'apetite', array['nao_comeu', 'pouco'], 2, false, 'Apetite reduzido'),
      (8, 'agua', array['nao_bebeu', 'pouco'], 2, false, 'Bebendo pouca água'),
      (9, 'agua', array['muito'], 3, false, 'Bebendo mais água que o normal'),
      (10, 'fezes', array['mole', 'diarreia'], 2, false, 'Fezes moles ou diarreia'),
      (11, 'fezes', array['ressecada', 'nao_fez'], 2, false, 'Dificuldade para evacuar'),
      (12, 'urina', array['mais'], 3, false, 'Urinando mais que o normal'),
      (13, 'urina', array['menos'], 2, false, 'Urinando menos que o normal'),
      (14, 'energia', array['muito_baixa', 'baixa'], 2, false, 'Pouca energia'),
      (15, 'humor', array['abatido'], 2, false, 'Abatimento'),
      (16, 'coceira', array['moderada', 'intensa'], 3, false, 'Coceira frequente'),
      (17, 'mobilidade', array['rigida', 'mancando'], 2, false, 'Dificuldade para se mover'),
      (18, 'sono', array['agitado'], 3, false, 'Sono agitado')
  ),
  achados as (
    select distinct on (r.campo) r.ordem, r.campo, r.urgente, r.titulo, s.dias
    from regras r
    cross join lateral (select public.diario_sequencia(p_pet, r.campo, r.valores) as dias) s
    where s.dias >= r.minimo
    order by r.campo, r.urgente desc, r.ordem
  )
  select jsonb_build_object(
    'alertas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'indicador', a.campo,
        'titulo', a.titulo,
        'dias', a.dias,
        'urgente', a.urgente,
        'texto', case when a.dias > 1 then 'Apareceu em ' || a.dias || ' registros seguidos. ' else 'Apareceu no último registro. ' end
          || case when a.urgente
               then 'Procure um veterinário agora.'
               else 'Vale conversar com o veterinário sobre isso.' end
      ) order by a.urgente desc, a.ordem)
      from achados a), '[]'::jsonb),
    'aviso', 'O PetLive organiza os registros e não faz diagnóstico. Só o veterinário pode avaliar o pet.'
  )
$$;

-- ============================================================
-- Salvar o dia (cria ou substitui o registro do pet naquele dia)
-- ============================================================
create or replace function public.diario_salvar(
  p_pet uuid,
  p_data date,
  p_valores jsonb,
  p_anotacao text default null,
  p_sintomas jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v jsonb := coalesce(p_valores, '{}'::jsonb);
  v_sintomas jsonb := coalesce(p_sintomas, '[]'::jsonb);
  v_anotacao text := nullif(btrim(coalesce(p_anotacao, '')), '');
  v_id uuid;
  v_novo boolean := false;
  v_item jsonb;
  v_sid uuid;
  v_nome text;
  v_nota text;
  v_foto text;
  v_foto_atual text;
  v_removidas jsonb;
  v_pet record;
  v_dest uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para registrar.' using errcode = '42501'; end if;
  if p_pet is null or not public.is_pet_owner(p_pet) then
    raise exception 'Sem acesso a este pet.' using errcode = '42501';
  end if;
  select p.nome, p.tutor_id, coalesce(p.em_memoria, false) as em_memoria into v_pet from public.pets p where p.id = p_pet;
  if v_pet.em_memoria then raise exception 'O diário não recebe registros de um pet em memória.' using errcode = '22023'; end if;
  -- Um dia de folga para o fuso do aparelho; registros antigos, até 90 dias.
  if p_data is null or p_data > current_date + 1 or p_data < current_date - 90 then
    raise exception 'Escolha um dia entre hoje e os últimos 90 dias.' using errcode = '22023';
  end if;
  if jsonb_typeof(v) <> 'object' or jsonb_typeof(v_sintomas) <> 'array' then
    raise exception 'Registro inválido. Atualize o app e tente de novo.' using errcode = '22023';
  end if;
  if jsonb_array_length(v_sintomas) > 10 then
    raise exception 'Cada dia aceita até 10 sintomas.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_anotacao, '')) > 500 then
    raise exception 'A anotação aceita até 500 caracteres.' using errcode = '22023';
  end if;
  if v_anotacao is null and jsonb_array_length(v_sintomas) = 0 and not exists (
    select 1 from jsonb_each_text(v) e
    where e.key in ('humor', 'apetite', 'energia', 'agua', 'sono', 'fezes', 'urina', 'coceira', 'mobilidade')
      and nullif(e.value, '') is not null
  ) then
    raise exception 'Marque pelo menos um item do dia.' using errcode = '22023';
  end if;

  select d.id into v_id from public.diario_saude d where d.pet_id = p_pet and d.data = p_data for update;
  begin
    if v_id is null then
      insert into public.diario_saude (pet_id, data, humor, apetite, energia, agua, sono, fezes, urina, coceira, mobilidade,
                                       anotacao, criado_por, atualizado_por)
      values (p_pet, p_data, nullif(v ->> 'humor', ''), nullif(v ->> 'apetite', ''), nullif(v ->> 'energia', ''),
              nullif(v ->> 'agua', ''), nullif(v ->> 'sono', ''), nullif(v ->> 'fezes', ''), nullif(v ->> 'urina', ''),
              nullif(v ->> 'coceira', ''), nullif(v ->> 'mobilidade', ''), v_anotacao, auth.uid(), auth.uid())
      on conflict (pet_id, data) do nothing
      returning id into v_id;
      v_novo := v_id is not null;
      -- Outra pessoa da guarda registrou o mesmo dia no mesmo instante.
      if v_id is null then
        select d.id into v_id from public.diario_saude d where d.pet_id = p_pet and d.data = p_data for update;
      end if;
    end if;
    if not v_novo then
      update public.diario_saude set
        humor = nullif(v ->> 'humor', ''), apetite = nullif(v ->> 'apetite', ''), energia = nullif(v ->> 'energia', ''),
        agua = nullif(v ->> 'agua', ''), sono = nullif(v ->> 'sono', ''), fezes = nullif(v ->> 'fezes', ''),
        urina = nullif(v ->> 'urina', ''), coceira = nullif(v ->> 'coceira', ''), mobilidade = nullif(v ->> 'mobilidade', ''),
        anotacao = v_anotacao, atualizado_por = auth.uid(), atualizado_em = now()
      where id = v_id;
    end if;
  exception when check_violation then
    raise exception 'Escolha uma das opções de cada item.' using errcode = '22023';
  end;

  -- Sintomas: o que não veio na lista sai; o resto é atualizado ou criado.
  with fora as (
    delete from public.diario_sintomas s
    where s.registro_id = v_id
      and not exists (select 1 from jsonb_array_elements(v_sintomas) e where e ->> 'id' = s.id::text)
    returning s.foto_path
  )
  select coalesce(jsonb_agg(foto_path) filter (where foto_path is not null), '[]'::jsonb) into v_removidas from fora;

  for v_item in select * from jsonb_array_elements(v_sintomas) loop
    v_nome := btrim(coalesce(v_item ->> 'nome', ''));
    v_nota := nullif(btrim(coalesce(v_item ->> 'anotacao', '')), '');
    v_foto := nullif(v_item ->> 'foto_path', '');
    if v_nome = '' or char_length(v_nome) > 60 then
      raise exception 'Dê um nome de até 60 caracteres para cada sintoma.' using errcode = '22023';
    end if;
    if char_length(coalesce(v_nota, '')) > 300 then
      raise exception 'A anotação do sintoma aceita até 300 caracteres.' using errcode = '22023';
    end if;
    v_sid := null;
    v_foto_atual := null;
    select s.id, s.foto_path into v_sid, v_foto_atual from public.diario_sintomas s
    where s.registro_id = v_id and s.id::text = v_item ->> 'id';
    -- Foto nova só da pasta de quem está registrando.
    if v_foto is not null and v_foto is distinct from v_foto_atual
       and v_foto not like auth.uid()::text || '/diario/%' then
      raise exception 'Não deu para usar esta foto. Escolha de novo.' using errcode = '22023';
    end if;
    if v_sid is null then
      insert into public.diario_sintomas (registro_id, pet_id, nome, anotacao, foto_path, criado_por)
      values (v_id, p_pet, v_nome, v_nota, v_foto, auth.uid());
    else
      if v_foto_atual is not null and v_foto is distinct from v_foto_atual then
        v_removidas := v_removidas || to_jsonb(v_foto_atual);
      end if;
      update public.diario_sintomas set nome = v_nome, anotacao = v_nota, foto_path = v_foto where id = v_sid;
    end if;
  end loop;

  if v_novo then
    insert into public.pet_activity (pet_id, autor_id, tipo, ref_id, resumo)
    values (p_pet, auth.uid(), 'diario', v_id, 'registrou o diário de saúde de ' || to_char(p_data, 'DD/MM'));
    -- Aviso só quando o pet é dividido com alguém e o Premium do titular está ativo.
    if exists (select 1 from public.pet_members m where m.pet_id = p_pet)
       and (select plano from public.profiles where id = v_pet.tutor_id) = 'premium' then
      for v_dest in
        select v_pet.tutor_id union select m.user_id from public.pet_members m where m.pet_id = p_pet
      loop
        if v_dest <> auth.uid() then
          insert into public.notification_log (user_id, pet_id, type, title, body, deep_link)
          values (v_dest, p_pet, 'guarda', v_pet.nome || ': nova atualização',
                  public.guarda_nome(auth.uid()) || ' registrou o diário de saúde de ' || to_char(p_data, 'DD/MM') || '.',
                  '/pet/' || p_pet || '/atualizacoes');
        end if;
      end loop;
    end if;
  end if;

  return jsonb_build_object('id', v_id, 'novo', v_novo, 'fotos_removidas', v_removidas)
         || public.diario_alertas(p_pet);
end;
$$;

revoke all on function public.diario_sequencia(uuid, text, text[]) from public, anon;
revoke all on function public.diario_alertas(uuid) from public, anon;
revoke all on function public.diario_salvar(uuid, date, jsonb, text, jsonb) from public, anon;
grant execute on function public.diario_sequencia(uuid, text, text[]) to authenticated;
grant execute on function public.diario_alertas(uuid) to authenticated;
grant execute on function public.diario_salvar(uuid, date, jsonb, text, jsonb) to authenticated;

-- ============================================================
-- LGPD: o diário entra na exportação. Na exclusão, os registros saem com o
-- pet (cascade) e as fotos com a pasta da conta no bucket `anexos`.
-- ============================================================
do $$ begin
  if to_regprocedure('public.exportar_meus_dados_sem_diario()') is null then
    alter function public.exportar_meus_dados() rename to exportar_meus_dados_sem_diario;
  end if;
end $$;
revoke all on function public.exportar_meus_dados_sem_diario() from public, anon, authenticated;

create or replace function public.exportar_meus_dados()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tutor uuid := auth.uid();
begin
  if v_tutor is null then raise exception 'Entre na sua conta.'; end if;
  return public.exportar_meus_dados_sem_diario() || jsonb_build_object(
    -- Dos meus pets (inclusive o que outra pessoa da guarda registrou) e o
    -- que eu registrei em pets de outras contas.
    'diario_de_saude', coalesce((
      select jsonb_agg(jsonb_build_object(
        'pet', p.nome, 'data', d.data, 'humor', d.humor, 'apetite', d.apetite, 'energia', d.energia,
        'agua', d.agua, 'sono', d.sono, 'fezes', d.fezes, 'urina', d.urina, 'coceira', d.coceira,
        'mobilidade', d.mobilidade, 'anotacao', d.anotacao,
        'registrado_por_mim', d.criado_por = v_tutor, 'criado_em', d.criado_em, 'atualizado_em', d.atualizado_em,
        'sintomas', coalesce((
          select jsonb_agg(jsonb_build_object('nome', s.nome, 'anotacao', s.anotacao, 'tem_foto', s.foto_path is not null)
                           order by s.criado_em, s.id)
          from public.diario_sintomas s where s.registro_id = d.id), '[]'::jsonb)
      ) order by d.data, d.id)
      from public.diario_saude d join public.pets p on p.id = d.pet_id
      where p.tutor_id = v_tutor or d.criado_por = v_tutor), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.exportar_meus_dados() from public, anon;
grant execute on function public.exportar_meus_dados() to authenticated;
