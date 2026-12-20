-- PetLive Academy: artigos para o tutor, com categoria e público (espécie,
-- faixa de idade, raça e condição de saúde). O app já traz artigos
-- embutidos (apps/tutor/src/academy/artigos.ts); os publicados aqui somam
-- ou substituem pelo mesmo id e ficam guardados no aparelho para leitura
-- sem internet. A escrita é do admin (service_role); o tutor só lê os
-- publicados.

create table public.academy_artigos (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(id) <= 60),
  categoria text not null check (categoria in ('saude', 'alimentacao', 'comportamento', 'cuidados', 'fases', 'condicoes')),
  titulo text not null check (char_length(btrim(titulo)) between 3 and 90),
  resumo text not null check (char_length(btrim(resumo)) between 10 and 200),
  -- Blocos: [{"tipo":"p","texto":...}, {"tipo":"titulo","texto":...}, {"tipo":"lista","itens":[...]}]
  corpo jsonb not null check (jsonb_typeof(corpo) = 'array' and jsonb_array_length(corpo) between 1 and 60),
  especies text[] not null default '{}' check (especies <@ array['cao', 'gato']::text[]),
  idade_min_meses int check (idade_min_meses between 0 and 360),
  idade_max_meses int check (idade_max_meses between 0 and 360),
  -- Chaves de catalogo_condicoes.
  condicoes text[] not null default '{}',
  -- Raças em minúsculas e sem acento.
  racas text[] not null default '{}',
  minutos int not null default 3 check (minutos between 1 and 60),
  revisado_por text check (char_length(revisado_por) between 1 and 80),
  crmv text check (char_length(crmv) between 1 and 30),
  publicado boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint academy_faixa_idade check (idade_min_meses is null or idade_max_meses is null or idade_min_meses <= idade_max_meses),
  -- Artigo sobre condição de saúde só vai ao ar revisado por veterinário.
  constraint academy_condicao_revisada check (not publicado or cardinality(condicoes) = 0 or (revisado_por is not null and crmv is not null))
);
create index academy_artigos_publicados on public.academy_artigos (categoria, titulo) where publicado;

create or replace function public.academy_artigos_atualizado()
returns trigger language plpgsql set search_path = public as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;
create trigger academy_artigos_atualizado before update on public.academy_artigos
  for each row execute function public.academy_artigos_atualizado();

alter table public.academy_artigos enable row level security;
revoke all on public.academy_artigos from public, anon, authenticated;
grant select on public.academy_artigos to authenticated;
create policy "academy_artigos: publicados para quem está logado" on public.academy_artigos
  for select to authenticated using (publicado);

notify pgrst, 'reload schema';
