-- PetLive: novas categorias de despesa e despesas recorrentes.
-- Continua sendo só registro: nada é pago, cobrado nem lançado sozinho. A
-- recorrente é um modelo; a despesa só existe quando o tutor toca em "Lançar".

-- ============================================================
-- Categorias novas
-- ============================================================
alter table public.despesas drop constraint if exists despesas_categoria_check;
alter table public.despesas add constraint despesas_categoria_check check (categoria in (
  'racao', 'veterinario', 'banho_tosa', 'remedios', 'acessorios', 'hotel_creche',
  'suplementos', 'exames', 'vacinas', 'plano_saude', 'brinquedos', 'outros'
));

-- ============================================================
-- Despesas recorrentes
-- ============================================================
create table public.despesas_recorrentes (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- Null = de todos os pets.
  pet_id uuid references public.pets (id) on delete set null,
  categoria text not null check (categoria in (
    'racao', 'veterinario', 'banho_tosa', 'remedios', 'acessorios', 'hotel_creche',
    'suplementos', 'exames', 'vacinas', 'plano_saude', 'brinquedos', 'outros'
  )),
  valor_centavos int not null check (valor_centavos between 1 and 100000000),
  descricao text not null check (char_length(btrim(descricao)) between 1 and 80),
  -- Intervalo em meses: mensal, bimestral, trimestral, semestral ou anual.
  intervalo_meses smallint not null check (intervalo_meses in (1, 2, 3, 6, 12)),
  -- Dia de vencimento desejado. Em mês curto vale o último dia, sem "escorregar"
  -- de 31 para 28 nos meses seguintes.
  dia smallint not null check (dia between 1 and 31),
  proxima_em date not null,
  criado_em timestamptz not null default now()
);
create index despesas_recorrentes_tutor on public.despesas_recorrentes (tutor_id, proxima_em);

alter table public.despesas_recorrentes enable row level security;
revoke all on public.despesas_recorrentes from public, anon, authenticated;
grant select, insert, update, delete on public.despesas_recorrentes to authenticated;

create policy "despesas_recorrentes: tutor lê as suas" on public.despesas_recorrentes
  for select to authenticated using (tutor_id = auth.uid());
create policy "despesas_recorrentes: tutor cria as suas" on public.despesas_recorrentes
  for insert to authenticated
  with check (
    tutor_id = auth.uid()
    and (pet_id is null or exists (select 1 from public.pets p where p.id = pet_id and p.tutor_id = auth.uid()))
  );
create policy "despesas_recorrentes: tutor edita as suas" on public.despesas_recorrentes
  for update to authenticated
  using (tutor_id = auth.uid())
  with check (
    tutor_id = auth.uid()
    and (pet_id is null or exists (select 1 from public.pets p where p.id = pet_id and p.tutor_id = auth.uid()))
  );
create policy "despesas_recorrentes: tutor apaga as suas" on public.despesas_recorrentes
  for delete to authenticated using (tutor_id = auth.uid());

comment on table public.despesas_recorrentes is 'Modelos de gasto que se repete (só registro; nada é lançado sozinho).';

-- Lança a despesa da vez e empurra o vencimento, numa transação só: sem isso
-- uma falha no meio deixaria a despesa criada e o vencimento parado, e o
-- próximo toque lançaria de novo. Roda com os direitos de quem chama (RLS).
create function public.lancar_despesa_recorrente(p_id uuid, p_data date)
returns date
language plpgsql
security invoker
set search_path = public
as $$
declare
  v public.despesas_recorrentes%rowtype;
  v_mes date;
  v_proxima date;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if p_data is null or p_data < date '2000-01-01' or p_data > current_date + 1 then
    raise exception 'Data inválida para a despesa.';
  end if;
  select * into v from public.despesas_recorrentes where id = p_id and tutor_id = auth.uid() for update;
  if not found then raise exception 'Despesa recorrente não encontrada.'; end if;

  insert into public.despesas (tutor_id, pet_id, categoria, valor_centavos, data, anotacao)
  values (v.tutor_id, v.pet_id, v.categoria, v.valor_centavos, p_data, v.descricao);

  v_mes := (date_trunc('month', v.proxima_em) + make_interval(months => v.intervalo_meses))::date;
  v_proxima := v_mes + (least(v.dia, extract(day from (v_mes + interval '1 month' - interval '1 day'))::int) - 1);
  update public.despesas_recorrentes set proxima_em = v_proxima where id = v.id;
  return v_proxima;
end $$;
revoke all on function public.lancar_despesa_recorrente(uuid, date) from public, anon;
grant execute on function public.lancar_despesa_recorrente(uuid, date) to authenticated;

-- ============================================================
-- Exportação LGPD: o exportador atual continua valendo e ganha as recorrentes
-- ============================================================
do $$ begin
  if to_regprocedure('public.exportar_meus_dados_sem_recorrentes()') is null then
    alter function public.exportar_meus_dados() rename to exportar_meus_dados_sem_recorrentes;
  end if;
end $$;
revoke all on function public.exportar_meus_dados_sem_recorrentes() from public, anon, authenticated;

create or replace function public.exportar_meus_dados() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_tutor uuid := auth.uid();
begin
  if v_tutor is null then raise exception 'Entre na sua conta.'; end if;
  return public.exportar_meus_dados_sem_recorrentes() || jsonb_build_object(
    'despesas_recorrentes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'descricao', r.descricao, 'categoria', r.categoria, 'valor', r.valor_centavos / 100.0,
        'intervalo_meses', r.intervalo_meses, 'dia', r.dia, 'proxima_em', r.proxima_em, 'pet', p.nome
      ) order by r.criado_em, r.id), '[]'::jsonb)
      from public.despesas_recorrentes r left join public.pets p on p.id = r.pet_id
      where r.tutor_id = v_tutor
    )
  );
end $$;
revoke all on function public.exportar_meus_dados() from public, anon;
grant execute on function public.exportar_meus_dados() to authenticated;
