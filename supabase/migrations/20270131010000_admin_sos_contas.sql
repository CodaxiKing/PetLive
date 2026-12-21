-- Painel admin: uso de cada opção do SOS e a aba Contas.
--
-- 1) Evento sos_opcao ({"opcao": "triagem"}): o app marca cada opção tocada
--    dentro do SOS. Aplicar ANTES de publicar o app que envia este evento: a
--    fila vai em lote e um evento fora da lista recusa o lote inteiro.
-- 2) admin_sos_uso(): quantas vezes cada opção do SOS foi usada (30 dias).
-- 3) admin_contas(): todas as contas com pets, plano, assinatura e se a conta
--    está ativa (abriu o app nos últimos 30 dias), inativa ou suspensa.

alter table public.eventos_uso drop constraint eventos_uso_evento_check;
alter table public.eventos_uso add constraint eventos_uso_evento_check check (evento in (
  'app_aberto',
  'lembrete_concluido',
  'sos_aberto',
  'sos_ligou',
  'sos_rota',
  'sos_opcao',
  'guia_aberto',
  'premium_bloqueio',
  'paywall_visto',
  'premium_compra_iniciada',
  'premium_compra_concluida'
));

create or replace function public.admin_sos_uso(p_dias int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_desde timestamptz := now() - make_interval(days => least(greatest(coalesce(p_dias, 30), 1), 365));
begin
  perform public.admin_exigir(array['financeiro', 'suporte', 'moderacao', 'marketing', 'leitura']);
  return jsonb_build_object(
    'dias', least(greatest(coalesce(p_dias, 30), 1), 365),
    'aberturas', (select count(*) from eventos_uso where evento = 'sos_aberto' and ocorreu_em > v_desde),
    'tutores', (select count(distinct user_id) from eventos_uso where evento = 'sos_aberto' and ocorreu_em > v_desde),
    'opcoes', jsonb_build_object(
      'ligar_clinica', (select count(*) from eventos_uso where evento = 'sos_ligou' and props ->> 'destino' = 'clinica' and ocorreu_em > v_desde),
      'ligar_veterinario', (select count(*) from eventos_uso where evento = 'sos_ligou' and props ->> 'destino' = 'veterinario' and ocorreu_em > v_desde),
      'rota', (select count(*) from eventos_uso where evento = 'sos_rota' and ocorreu_em > v_desde),
      'aviso_chegada', (select count(*) from sos_arrivals where criado_em > v_desde),
      'clinica_ver', (select count(*) from eventos_uso where evento = 'sos_opcao' and props ->> 'opcao' = 'clinica_ver' and ocorreu_em > v_desde),
      'bairro', (select count(*) from eventos_uso where evento = 'sos_opcao' and props ->> 'opcao' = 'bairro' and ocorreu_em > v_desde),
      'levar_clinica', (select count(*) from eventos_uso where evento = 'sos_opcao' and props ->> 'opcao' in ('levar_clinica', 'chegada_acompanhar') and ocorreu_em > v_desde),
      'triagem', (select count(*) from eventos_uso where evento = 'sos_opcao' and props ->> 'opcao' = 'triagem' and ocorreu_em > v_desde),
      'primeiros_socorros', (select count(*) from eventos_uso where evento = 'sos_opcao' and props ->> 'opcao' = 'primeiros_socorros' and ocorreu_em > v_desde),
      'intoxicacao', (select count(*) from eventos_uso where evento = 'sos_opcao' and props ->> 'opcao' = 'intoxicacao' and ocorreu_em > v_desde),
      'achei', (select count(*) from eventos_uso where evento = 'sos_opcao' and props ->> 'opcao' = 'achei' and ocorreu_em > v_desde)
    ),
    'segundos_ate_ligar', (
      select percentile_cont(0.5) within group (order by (props ->> 'segundos')::numeric)
      from eventos_uso where evento = 'sos_ligou' and ocorreu_em > v_desde and props ->> 'segundos' ~ '^\d+$'
    )
  );
end;
$$;

-- Situação: suspensa (bloqueada), ativa (abriu o app em 30 dias) ou inativa.
-- p_filtro: todas, pagantes, gratis, ativas, inativas, suspensas, sem_pet.
create or replace function public.admin_contas(p_busca text default null, p_filtro text default 'todas', p_limite int default 500)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_busca text := nullif(trim(coalesce(p_busca, '')), '');
  v_filtro text := coalesce(nullif(p_filtro, ''), 'todas');
begin
  perform public.admin_exigir(array['financeiro', 'suporte', 'moderacao', 'leitura']);
  return (
    with base as (
      select
        u.id,
        coalesce(p.nome, split_part(u.email, '@', 1)) as nome,
        u.email,
        coalesce(p.plano, 'gratis') as plano,
        u.created_at as criado_em,
        u.last_sign_in_at as ultimo_login,
        (select max(e.ocorreu_em) from eventos_uso e where e.user_id = u.id and e.evento = 'app_aberto') as ultimo_uso,
        coalesce(u.banned_until > now(), false) as suspensa,
        (select s from subscriptions s where s.tutor_id = u.id
          order by (s.status in ('em_teste', 'ativa', 'pagamento_falhou', 'cancelando') and s.periodo_fim > now()) desc,
            s.criado_em desc, s.id desc limit 1) as ass,
        coalesce((select jsonb_agg(jsonb_build_object(
            'nome', pt.nome, 'especie', pt.especie, 'raca', pt.raca, 'nascimento', pt.nascimento,
            'em_memoria', pt.em_memoria, 'criado_em', pt.criado_em) order by pt.criado_em)
          from pets pt where pt.tutor_id = u.id and pt.ativo), '[]'::jsonb) as pets
      from auth.users u
      left join profiles p on p.id = u.id
      where v_busca is null
         or u.email ilike '%' || v_busca || '%'
         or p.nome ilike '%' || v_busca || '%'
         or exists (select 1 from pets pt where pt.tutor_id = u.id and pt.nome ilike '%' || v_busca || '%')
    ),
    contas as (
      select b.*,
        case when b.suspensa then 'suspensa'
             when coalesce(b.ultimo_uso, b.ultimo_login) > now() - interval '30 days' then 'ativa'
             else 'inativa' end as situacao,
        (b.ass).status in ('em_teste', 'ativa', 'pagamento_falhou', 'cancelando') and (b.ass).periodo_fim > now() as pagando
      from base b
    )
    select jsonb_build_object(
      'resumo', jsonb_build_object(
        'total', (select count(*) from contas),
        'ativas', (select count(*) from contas where situacao = 'ativa'),
        'inativas', (select count(*) from contas where situacao = 'inativa'),
        'suspensas', (select count(*) from contas where situacao = 'suspensa'),
        'pagantes', (select count(*) from contas where plano = 'premium' or coalesce(pagando, false)),
        'sem_pet', (select count(*) from contas where jsonb_array_length(pets) = 0),
        'pets', (select coalesce(sum(jsonb_array_length(pets)), 0) from contas)
      ),
      'contas', coalesce((
        select jsonb_agg(linha) from (
          select jsonb_build_object(
            'id', c.id, 'nome', c.nome, 'email', c.email, 'plano', c.plano,
            'criado_em', c.criado_em, 'ultimo_login', c.ultimo_login, 'ultimo_uso', c.ultimo_uso,
            'situacao', c.situacao, 'pagando', coalesce(c.pagando, false), 'pets', c.pets,
            'assinatura', case when c.ass is null then null else jsonb_build_object(
              'status', (c.ass).status, 'ciclo', (c.ass).ciclo, 'provedor', (c.ass).provedor,
              'forma_pagamento', (c.ass).forma_pagamento, 'valor_centavos', (c.ass).valor_centavos,
              'periodo_fim', (c.ass).periodo_fim) end
          ) as linha
          from contas c
          where case v_filtro
            when 'pagantes' then c.plano = 'premium' or coalesce(c.pagando, false)
            when 'gratis' then c.plano <> 'premium' and not coalesce(c.pagando, false)
            when 'ativas' then c.situacao = 'ativa'
            when 'inativas' then c.situacao = 'inativa'
            when 'suspensas' then c.situacao = 'suspensa'
            when 'sem_pet' then jsonb_array_length(c.pets) = 0
            else true end
          order by c.criado_em desc
          limit least(greatest(coalesce(p_limite, 500), 1), 2000)
        ) t
      ), '[]'::jsonb)
    )
  );
end;
$$;

revoke all on function public.admin_sos_uso(int), public.admin_contas(text, text, int) from public, anon;
grant execute on function public.admin_sos_uso(int), public.admin_contas(text, text, int) to authenticated;
notify pgrst, 'reload schema';
