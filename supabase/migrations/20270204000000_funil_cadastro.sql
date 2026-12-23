-- Onde as pessoas param entre abrir o app e criar o primeiro lembrete.
-- Contagem anônima: o app soma 1 por celular em cada etapa, sem conta, sem
-- identificador e só com o dia. Assim entra também quem desiste antes de ter
-- conta, o que eventos_uso (só de quem está logado) não mostra.

create table if not exists public.etapas_cadastro (
  dia date not null default (now() at time zone 'America/Sao_Paulo')::date,
  etapa text not null check (etapa in (
    'boas_vindas', 'cadastro_iniciado', 'cadastro_enviado', 'conta_pronta',
    'pet_aberto', 'pet_salvo', 'primeiro_lembrete', 'conta_antiga'
  )),
  celulares int not null default 0 check (celulares >= 0),
  primary key (dia, etapa)
);

alter table public.etapas_cadastro enable row level security;
revoke all on table public.etapas_cadastro from public, anon, authenticated;

comment on table public.etapas_cadastro is
  'Quantos celulares passaram por cada etapa do primeiro uso, por dia. Sem dado pessoal.';

-- Quem ainda não tem conta também conta, por isso anon pode chamar. Como
-- qualquer um pode somar, o número é uma estimativa, e há um teto por dia.
create or replace function public.registrar_etapa_cadastro(p_etapa text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_etapa is null or p_etapa not in (
    'boas_vindas', 'cadastro_iniciado', 'cadastro_enviado', 'conta_pronta',
    'pet_aberto', 'pet_salvo', 'primeiro_lembrete', 'conta_antiga'
  ) then
    raise exception 'Etapa inválida.';
  end if;
  insert into etapas_cadastro as e (etapa, celulares)
  values (p_etapa, 1)
  on conflict (dia, etapa) do update
    set celulares = e.celulares + 1
    where e.celulares < 100000;
end;
$$;

revoke all on function public.registrar_etapa_cadastro(text) from public;
grant execute on function public.registrar_etapa_cadastro(text) to anon, authenticated;

create or replace function public.admin_funil_cadastro(p_dias int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.admin_exigir(array['financeiro', 'marketing', 'leitura']);
  if p_dias is null or p_dias < 1 or p_dias > 365 then
    raise exception 'Período inválido.';
  end if;
  return jsonb_build_object(
    'dias', p_dias,
    'etapas', coalesce((
      select jsonb_object_agg(t.etapa, t.total)
      from (
        select etapa, sum(celulares) as total
        from etapas_cadastro
        where dia > (now() at time zone 'America/Sao_Paulo')::date - p_dias
        group by etapa
      ) t
    ), '{}'::jsonb)
  );
end;
$$;

revoke all on function public.admin_funil_cadastro(int) from public, anon;
grant execute on function public.admin_funil_cadastro(int) to authenticated;
