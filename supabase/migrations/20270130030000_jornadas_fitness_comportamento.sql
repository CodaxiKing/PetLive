-- Jornadas do pet, fitness (escore corporal, atividades e meta),
-- comportamento (diário, adestramento, socialização e enriquecimento) e o
-- controle ambiental no diário de saúde.
--
-- Como no resto da saúde ampliada: o app organiza o que o tutor observa e
-- o que o veterinário definiu; não diagnostica nem prescreve.

-- ============================================================
-- 1. Jornadas: progresso de um roteiro (as etapas ficam no app)
-- ============================================================
create table public.jornadas_pet (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  tipo text not null check (tipo in ('filhote', 'adotado', 'adulto', 'gestante', 'pos_operatorio')),
  inicio date not null,
  status text not null default 'ativa' check (status in ('ativa', 'concluida', 'encerrada')),
  -- Ids das etapas feitas (definidas em apps/tutor/src/jornadas/jornadas.ts).
  feitos text[] not null default '{}' check (cardinality(feitos) <= 60),
  observacao text check (char_length(observacao) <= 500),
  encerrada_em timestamptz,
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
-- Uma jornada ativa de cada tipo por pet.
create unique index jornadas_pet_uma_ativa on public.jornadas_pet (pet_id, tipo) where status = 'ativa';
create index jornadas_pet_pet on public.jornadas_pet (pet_id, criado_em desc);

create or replace function public.jornadas_pet_conferir()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.pet_id := old.pet_id;
    new.tipo := old.tipo;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
    if old.status = 'ativa' and new.status <> 'ativa' then new.encerrada_em := now(); end if;
    if new.status = 'ativa' then new.encerrada_em := null; end if;
  end if;
  -- Etapas sem repetição.
  new.feitos := array(select distinct f from unnest(new.feitos) f where char_length(f) between 1 and 40 order by f);
  new.atualizado_em := now();
  return new;
end;
$$;
create trigger jornadas_pet_conferir before insert or update on public.jornadas_pet
  for each row execute function public.jornadas_pet_conferir();

-- ============================================================
-- 2. Escore de condição corporal (1 a 9) e histórico
-- ============================================================
create table public.escore_corporal (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  dia date not null,
  escore int not null check (escore between 1 and 9),
  avaliado_por text not null default 'tutor' check (avaliado_por in ('tutor', 'veterinario')),
  observacao text check (char_length(observacao) <= 300),
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index escore_corporal_pet on public.escore_corporal (pet_id, dia desc);

-- ============================================================
-- 3. Atividades do dia (passeio, brincadeira, natação...) e meta
-- ============================================================
create table public.atividades_pet (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  dia date not null,
  tipo text not null check (tipo in ('passeio', 'corrida', 'brincadeira', 'natacao', 'agility', 'fisioterapia', 'faro', 'caca', 'outro')),
  minutos int not null check (minutos between 1 and 600),
  intensidade text not null default 'moderada' check (intensidade in ('leve', 'moderada', 'intensa')),
  observacao text check (char_length(observacao) <= 300),
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index atividades_pet_pet on public.atividades_pet (pet_id, dia desc);

-- Meta de atividade: uma por pet. As limitações vêm do veterinário.
create table public.metas_atividade (
  pet_id uuid primary key references public.pets (id) on delete cascade,
  minutos_dia int not null check (minutos_dia between 5 and 600),
  intensidade_max text not null default 'intensa' check (intensidade_max in ('leve', 'moderada', 'intensa')),
  limitacoes text check (char_length(limitacoes) <= 300),
  definida_por text check (char_length(definida_por) between 1 and 80),
  atualizado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  atualizado_em timestamptz not null default now()
);

create or replace function public.metas_atividade_conferir()
returns trigger language plpgsql set search_path = public as $$
begin
  new.atualizado_por := auth.uid();
  new.atualizado_em := now();
  return new;
end;
$$;
create trigger metas_atividade_conferir before insert or update on public.metas_atividade
  for each row execute function public.metas_atividade_conferir();

-- ============================================================
-- 4. Comportamento: diário, treino, socialização e enriquecimento
-- ============================================================
create table public.diario_comportamento (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  dia date not null,
  tipo text not null check (tipo in ('comportamento', 'treino', 'socializacao', 'enriquecimento')),
  -- O que: o comportamento observado, o comando treinado ou a experiência.
  assunto text not null check (char_length(btrim(assunto)) between 1 and 60),
  -- Treino e socialização: como foi.
  resultado text check (resultado in ('bom', 'parcial', 'dificil')),
  -- Comportamento: intensidade de 0 a 10.
  intensidade int check (intensidade between 0 and 10),
  -- O que aconteceu antes (gatilho) ou observação livre.
  gatilho text check (char_length(gatilho) <= 120),
  observacao text check (char_length(observacao) <= 500),
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index diario_comportamento_pet on public.diario_comportamento (pet_id, dia desc);

-- ============================================================
-- 5. Controle ambiental no diário de saúde
-- ============================================================
alter table public.diario_saude
  add column if not exists temperatura numeric(4, 1) check (temperatura between -20 and 55),
  add column if not exists umidade int check (umidade between 0 and 100),
  add column if not exists desencadeadores text[] not null default '{}' check (cardinality(desencadeadores) <= 12);
-- Um dia só com o ambiente anotado também vale.
alter table public.diario_saude drop constraint if exists diario_saude_nao_vazio;
alter table public.diario_saude add constraint diario_saude_nao_vazio check (
  num_nonnulls(humor, apetite, energia, agua, sono, sono_horas, fezes, fezes_vezes, urina, coceira, mobilidade, observacao, foto_path, temperatura, umidade) > 0
  or cardinality(sintomas) > 0
  or cardinality(desencadeadores) > 0
);

-- ============================================================
-- 6. Acesso: quem cuida do pet, como no resto da saúde
-- ============================================================
do $$
declare
  t text;
begin
  foreach t in array array['jornadas_pet', 'escore_corporal', 'atividades_pet', 'metas_atividade', 'diario_comportamento'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "%s: quem cuida do pet lê" on public.%I for select to authenticated using (public.is_pet_owner(pet_id))', t, t);
    execute format('create policy "%s: quem cuida do pet cria" on public.%I for insert to authenticated with check (public.is_pet_owner(pet_id))', t, t);
    execute format('create policy "%s: quem cuida do pet altera" on public.%I for update to authenticated using (public.is_pet_owner(pet_id)) with check (public.is_pet_owner(pet_id))', t, t);
    execute format('create policy "%s: quem cuida do pet apaga" on public.%I for delete to authenticated using (public.is_pet_owner(pet_id))', t, t);
    execute format('create trigger zz_plano_limite_registro before insert or update or delete on public.%I for each row execute function public.plano_limitar_registro_pet()', t);
  end loop;
end $$;

-- ============================================================
-- 7. Exportação LGPD: o exportador atual continua valendo e ganha estas tabelas
-- ============================================================
alter function public.exportar_meus_dados() rename to exportar_meus_dados_sem_jornadas;
revoke all on function public.exportar_meus_dados_sem_jornadas() from public, anon, authenticated;

create function public.exportar_meus_dados() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_tutor uuid := auth.uid();
begin
  if v_tutor is null then raise exception 'Entre na sua conta.'; end if;
  return public.exportar_meus_dados_sem_jornadas() || jsonb_build_object(
    'jornadas_pet', (select coalesce(jsonb_agg(to_jsonb(x) order by x.criado_em, x.id), '[]'::jsonb)
      from public.jornadas_pet x join public.pets p on p.id = x.pet_id where p.tutor_id = v_tutor),
    'escore_corporal', (select coalesce(jsonb_agg(to_jsonb(x) order by x.dia, x.id), '[]'::jsonb)
      from public.escore_corporal x join public.pets p on p.id = x.pet_id where p.tutor_id = v_tutor),
    'atividades_pet', (select coalesce(jsonb_agg(to_jsonb(x) order by x.dia, x.id), '[]'::jsonb)
      from public.atividades_pet x join public.pets p on p.id = x.pet_id where p.tutor_id = v_tutor),
    'metas_atividade', (select coalesce(jsonb_agg(to_jsonb(x) order by x.pet_id), '[]'::jsonb)
      from public.metas_atividade x join public.pets p on p.id = x.pet_id where p.tutor_id = v_tutor),
    'diario_comportamento', (select coalesce(jsonb_agg(to_jsonb(x) order by x.dia, x.id), '[]'::jsonb)
      from public.diario_comportamento x join public.pets p on p.id = x.pet_id where p.tutor_id = v_tutor)
  );
end;
$$;
revoke all on function public.exportar_meus_dados() from public, anon;
grant execute on function public.exportar_meus_dados() to authenticated;

notify pgrst, 'reload schema';
