-- Relatórios do admin (BUSINESS.md 4.4 e 14): funil do Premium por origem, com
-- os eventos que o app do tutor já grava em eventos_uso (premium_bloqueio,
-- paywall_visto, premium_compra_iniciada e premium_compra_concluida).
-- Cada etapa conta tutores diferentes, não toques: quem bateu três vezes no
-- mesmo bloqueio conta uma vez. A origem vem de props->>'origem'; sem origem
-- é quem abriu a tela do Premium pelo perfil. Tudo agregado, sem nomes.
-- Compra concluída é só a que a loja confirmou ("confirmada": true): a que
-- ficou em análise na loja ainda não é venda.

create or replace function public.admin_funil_premium(p_dias int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_desde timestamptz;
begin
  perform public.admin_exigir(array['financeiro', 'marketing', 'leitura']);
  if p_dias is null or p_dias < 1 or p_dias > 365 then
    raise exception 'Período inválido.';
  end if;
  v_desde := now() - make_interval(days => p_dias);
  return (
    with eventos as (
      select e.user_id, e.evento, coalesce(nullif(btrim(e.props ->> 'origem'), ''), 'perfil') as origem
      from eventos_uso e
      where e.ocorreu_em >= v_desde
        and e.evento in ('premium_bloqueio', 'paywall_visto', 'premium_compra_iniciada', 'premium_compra_concluida')
        and (e.evento <> 'premium_compra_concluida' or e.props -> 'confirmada' = 'true'::jsonb)
    ),
    por_origem as (
      select origem,
        count(distinct user_id) filter (where evento = 'premium_bloqueio') as bloqueios,
        count(distinct user_id) filter (where evento = 'paywall_visto') as paywall_visto,
        count(distinct user_id) filter (where evento = 'premium_compra_iniciada') as compra_iniciada,
        count(distinct user_id) filter (where evento = 'premium_compra_concluida') as compra_concluida
      from eventos
      group by origem
    )
    select jsonb_build_object(
      'dias', p_dias,
      'origens', coalesce((
        select jsonb_agg(to_jsonb(o) order by o.paywall_visto desc, o.bloqueios desc, o.origem) from por_origem o
      ), '[]'::jsonb),
      -- O total não é a soma das linhas: o mesmo tutor pode aparecer em mais de uma origem.
      'total', (
        select jsonb_build_object(
          'bloqueios', count(distinct user_id) filter (where evento = 'premium_bloqueio'),
          'paywall_visto', count(distinct user_id) filter (where evento = 'paywall_visto'),
          'compra_iniciada', count(distinct user_id) filter (where evento = 'premium_compra_iniciada'),
          'compra_concluida', count(distinct user_id) filter (where evento = 'premium_compra_concluida')
        )
        from eventos
      )
    )
  );
end;
$$;

revoke all on function public.admin_funil_premium(int) from public, anon;
grant execute on function public.admin_funil_premium(int) to authenticated;
