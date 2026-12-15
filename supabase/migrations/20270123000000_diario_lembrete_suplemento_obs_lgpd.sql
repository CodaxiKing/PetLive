-- 1. Lembrete diário do diário de saúde (mais um item da rotina).
-- 2. Efeitos adversos e resultados percebidos por suplemento.
-- 3. Módulos novos de saúde na exportação LGPD.
--
-- Exclusão LGPD: todas as tabelas novas de saúde apontam para pets com
-- "on delete cascade" e as fotos ficam no bucket anexos, na pasta de quem
-- enviou, que excluir_minha_conta já apaga. Não é preciso mudar a exclusão.

alter table public.reminders drop constraint if exists reminders_rotina_item_check;
alter table public.reminders add constraint reminders_rotina_item_check check (
  rotina_item in (
    'antipulgas', 'vermifugo', 'banho', 'dentes', 'aniversario',
    'tosa', 'unhas', 'ouvidos', 'escovacao', 'acessorios',
    'diario_saude',
    'senior_consulta', 'senior_pesagem', 'senior_exames'
  )
);

create table public.suplemento_observacoes (
  id uuid primary key default gen_random_uuid(),
  medication_id uuid not null references public.medications (id) on delete cascade,
  -- Copiado do suplemento pelo gatilho: é por ele que a RLS decide.
  pet_id uuid not null references public.pets (id) on delete cascade,
  tipo text not null check (tipo in ('resultado', 'efeito_adverso')),
  data date not null default current_date,
  texto text not null check (char_length(btrim(texto)) between 1 and 500),
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index suplemento_observacoes_medication on public.suplemento_observacoes (medication_id, data desc);
create index suplemento_observacoes_pet on public.suplemento_observacoes (pet_id, data desc);

create or replace function public.suplemento_observacoes_conferir()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_pet uuid;
begin
  if tg_op = 'UPDATE' then
    new.medication_id := old.medication_id;
    new.pet_id := old.pet_id;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
    return new;
  end if;
  select m.pet_id into v_pet from public.medications m where m.id = new.medication_id;
  if v_pet is null then
    raise exception 'Suplemento não encontrado.';
  end if;
  new.pet_id := v_pet;
  new.criado_em := now();
  return new;
end;
$$;
create trigger suplemento_observacoes_conferir before insert or update on public.suplemento_observacoes
  for each row execute function public.suplemento_observacoes_conferir();
create trigger zz_plano_limite_registro before insert or update or delete on public.suplemento_observacoes
  for each row execute function public.plano_limitar_registro_pet();

alter table public.suplemento_observacoes enable row level security;
revoke all on public.suplemento_observacoes from public, anon, authenticated;
grant select, insert, update, delete on public.suplemento_observacoes to authenticated;
create policy "suplemento_observacoes: quem cuida do pet lê" on public.suplemento_observacoes
  for select to authenticated using (public.is_pet_owner(pet_id));
create policy "suplemento_observacoes: quem cuida do pet cria" on public.suplemento_observacoes
  for insert to authenticated with check (public.is_pet_owner(pet_id));
create policy "suplemento_observacoes: quem cuida do pet altera" on public.suplemento_observacoes
  for update to authenticated using (public.is_pet_owner(pet_id)) with check (public.is_pet_owner(pet_id));
create policy "suplemento_observacoes: quem cuida do pet apaga" on public.suplemento_observacoes
  for delete to authenticated using (public.is_pet_owner(pet_id));

-- Exportação LGPD: o exportador atual continua valendo e ganha os módulos
-- novos de saúde dos pets de que a pessoa é titular.
do $$ begin
  if to_regprocedure('public.exportar_meus_dados_sem_saude_ampliada()') is null then
    alter function public.exportar_meus_dados() rename to exportar_meus_dados_sem_saude_ampliada;
  end if;
end $$;
revoke all on function public.exportar_meus_dados_sem_saude_ampliada() from public, anon, authenticated;

create or replace function public.exportar_meus_dados() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_tutor uuid := auth.uid();
  v_saude jsonb;
begin
  if v_tutor is null then raise exception 'Entre na sua conta.'; end if;
  -- Uma consulta por tabela, escrita por extenso: sem SQL dinâmico, o
  -- "supabase db lint" consegue conferir cada uma.
  with meus as (select p.id from public.pets p where p.tutor_id = v_tutor)
  select jsonb_build_object(
    'diario_saude', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.diario_saude x where x.pet_id in (select id from meus)), '[]'::jsonb),
    'condicoes_saude', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.condicoes_saude x where x.pet_id in (select id from meus)), '[]'::jsonb),
    'condicao_registros', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.condicao_registros x where x.pet_id in (select id from meus)), '[]'::jsonb),
    'marcacoes_corpo', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.marcacoes_corpo x where x.pet_id in (select id from meus)), '[]'::jsonb),
    'marcacao_registros', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.marcacao_registros x where x.pet_id in (select id from meus)), '[]'::jsonb),
    'alimentos_pet', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.alimentos_pet x where x.pet_id in (select id from meus)), '[]'::jsonb),
    'refeicoes_plano', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.refeicoes_plano x where x.pet_id in (select id from meus)), '[]'::jsonb),
    'refeicoes_servidas', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.refeicoes_servidas x where x.pet_id in (select id from meus)), '[]'::jsonb),
    'restricoes_alimentares', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.restricoes_alimentares x where x.pet_id in (select id from meus)), '[]'::jsonb),
    'transicoes_alimentares', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.transicoes_alimentares x where x.pet_id in (select id from meus)), '[]'::jsonb),
    'suplemento_observacoes', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.suplemento_observacoes x where x.pet_id in (select id from meus)), '[]'::jsonb),
    -- Cuidados concluídos: os dos seus pets e os que você mesmo concluiu.
    'cuidados_feitos', coalesce((select jsonb_agg(to_jsonb(c) order by c.feito_em, c.id) from public.cuidados_feitos c
      where c.feito_por = v_tutor or c.pet_id in (select id from meus)), '[]'::jsonb)
  ) into v_saude;
  return public.exportar_meus_dados_sem_saude_ampliada() || jsonb_build_object('saude_ampliada', v_saude);
end $$;
revoke all on function public.exportar_meus_dados() from public, anon;
grant execute on function public.exportar_meus_dados() to authenticated;
