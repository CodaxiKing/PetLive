-- Mapa corporal: marcações no corpo do pet (feridas, coceiras, nódulos,
-- lesões) e o acompanhamento de cada uma, com tamanho, anotação e foto.
--
-- O ponto é guardado na silhueta "canônica" (pet de lado, olhando para a
-- esquerda, tela de 300 x 200) e o lado diz se é o esquerdo ou o direito.
-- O app guarda o que o tutor marcou e mediu; não há avaliação da lesão.

create table public.marcacoes_corpo (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  lado text not null check (lado in ('esquerdo', 'direito')),
  x numeric(4, 1) not null check (x between 0 and 300),
  y numeric(4, 1) not null check (y between 0 and 200),
  regiao text not null check (regiao in (
    'orelhas', 'cabeca', 'pescoco', 'peito', 'dorso', 'flanco', 'barriga', 'pata_dianteira', 'pata_traseira', 'cauda')),
  tipo text not null check (tipo in ('ferida', 'coceira', 'nodulo', 'lesao', 'queda_pelo', 'outro')),
  descricao text check (char_length(descricao) between 1 and 200),
  notada_em date not null default current_date,
  resolvida_em date,
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  -- Um dia de folga cobre o fuso de quem registra perto da meia-noite.
  constraint marcacoes_corpo_sem_futuro check (notada_em <= (criado_em at time zone 'UTC')::date + 1),
  constraint marcacoes_corpo_resolvida_depois check (resolvida_em is null or resolvida_em >= notada_em)
);
create index marcacoes_corpo_pet on public.marcacoes_corpo (pet_id, criado_em desc);

create or replace function public.marcacoes_corpo_conferir()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.criado_em := now();
    new.atualizado_em := now();
    new.resolvida_em := null;
  else
    -- A marcação não muda de pet nem de lugar: as fotos são daquele ponto.
    new.pet_id := old.pet_id;
    new.lado := old.lado;
    new.x := old.x;
    new.y := old.y;
    new.regiao := old.regiao;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
    new.atualizado_em := now();
    if new.resolvida_em is not null and new.resolvida_em > current_date + 1 then
      raise exception 'A data não pode estar no futuro.';
    end if;
  end if;
  return new;
end;
$$;
create trigger marcacoes_corpo_conferir before insert or update on public.marcacoes_corpo
  for each row execute function public.marcacoes_corpo_conferir();

alter table public.marcacoes_corpo enable row level security;
revoke all on public.marcacoes_corpo from public, anon, authenticated;
grant select, insert, update, delete on public.marcacoes_corpo to authenticated;

create policy "marcacoes_corpo: quem cuida do pet lê" on public.marcacoes_corpo
  for select to authenticated using (public.is_pet_owner(pet_id));
create policy "marcacoes_corpo: quem cuida do pet marca" on public.marcacoes_corpo
  for insert to authenticated with check (public.is_pet_owner(pet_id));
create policy "marcacoes_corpo: quem cuida do pet altera" on public.marcacoes_corpo
  for update to authenticated using (public.is_pet_owner(pet_id)) with check (public.is_pet_owner(pet_id));
create policy "marcacoes_corpo: quem cuida do pet apaga" on public.marcacoes_corpo
  for delete to authenticated using (public.is_pet_owner(pet_id));

create table public.marcacao_registros (
  id uuid primary key default gen_random_uuid(),
  marcacao_id uuid not null references public.marcacoes_corpo (id) on delete cascade,
  -- Copiado da marcação pelo gatilho: é por ele que a RLS e o limite de plano decidem.
  pet_id uuid not null references public.pets (id) on delete cascade,
  data date not null default current_date,
  tamanho_mm numeric(4, 1) check (tamanho_mm > 0 and tamanho_mm <= 500),
  observacao text check (char_length(observacao) between 1 and 500),
  foto_path text,
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  constraint marcacao_registros_sem_futuro check (data <= (criado_em at time zone 'UTC')::date + 1),
  constraint marcacao_registros_nao_vazio check (num_nonnulls(tamanho_mm, observacao, foto_path) > 0)
);
create index marcacao_registros_marcacao on public.marcacao_registros (marcacao_id, data);
create index marcacao_registros_pet on public.marcacao_registros (pet_id);

create or replace function public.marcacao_registros_conferir()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_pet uuid;
begin
  if tg_op = 'UPDATE' then
    new.marcacao_id := old.marcacao_id;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
    -- A leitura no storage segue esta coluna: ela não pode apontar para o arquivo de outra pessoa.
    if new.foto_path is distinct from old.foto_path and new.foto_path is not null
       and (auth.uid() is null or new.foto_path not like auth.uid()::text || '/%') then
      raise exception 'A foto precisa estar na sua pasta.';
    end if;
  else
    new.criado_em := now();
  end if;
  select pet_id into v_pet from public.marcacoes_corpo where id = new.marcacao_id;
  if v_pet is null then
    raise exception 'Marcação não encontrada.';
  end if;
  new.pet_id := v_pet;
  return new;
end;
$$;
create trigger marcacao_registros_conferir before insert or update on public.marcacao_registros
  for each row execute function public.marcacao_registros_conferir();

alter table public.marcacao_registros enable row level security;
revoke all on public.marcacao_registros from public, anon, authenticated;
grant select, insert, update, delete on public.marcacao_registros to authenticated;

create policy "marcacao_registros: quem cuida do pet lê" on public.marcacao_registros
  for select to authenticated using (public.is_pet_owner(pet_id));
create policy "marcacao_registros: quem cuida do pet registra" on public.marcacao_registros
  for insert to authenticated
  with check (
    public.is_pet_owner(pet_id)
    and (foto_path is null or foto_path like auth.uid()::text || '/%')
  );
create policy "marcacao_registros: quem cuida do pet corrige" on public.marcacao_registros
  for update to authenticated using (public.is_pet_owner(pet_id)) with check (public.is_pet_owner(pet_id));
create policy "marcacao_registros: quem cuida do pet apaga" on public.marcacao_registros
  for delete to authenticated using (public.is_pet_owner(pet_id));

drop policy if exists "storage: fotos do mapa corporal para quem cuida" on storage.objects;
create policy "storage: fotos do mapa corporal para quem cuida" on storage.objects
  for select to authenticated
  using (bucket_id = 'anexos' and exists (
    select 1 from public.marcacao_registros r where r.foto_path = name and public.is_pet_owner(r.pet_id)));

-- Pet em somente leitura pelo plano: mesmas regras dos outros registros de saúde.
drop trigger if exists zz_plano_limite_registro on public.marcacoes_corpo;
create trigger zz_plano_limite_registro before insert or update or delete on public.marcacoes_corpo
  for each row execute function public.plano_limitar_registro_pet();
drop trigger if exists zz_plano_limite_registro on public.marcacao_registros;
create trigger zz_plano_limite_registro before insert or update or delete on public.marcacao_registros
  for each row execute function public.plano_limitar_registro_pet();
