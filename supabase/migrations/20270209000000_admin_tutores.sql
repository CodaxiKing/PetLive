-- Usuários e pets em cards: lista paginada com filtros, fotos dos pets e
-- pendências, e a ficha completa do tutor. Nada de dados de saúde por pet:
-- só contagens da conta (BUSINESS.md 17.3). admin_usuarios continua existindo
-- para o painel publicado antes desta versão.

create index if not exists eventos_uso_aberto_por_conta on public.eventos_uso (user_id, ocorreu_em desc) where evento = 'app_aberto';

create or replace function public.admin_tutores(
  p_busca text default null, p_filtro text default 'todos', p_ordem text default 'recentes',
  p_pagina int default 0, p_por_pagina int default 24)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_busca text := nullif(trim(coalesce(p_busca, '')), '');
  v_filtro text := coalesce(nullif(p_filtro, ''), 'todos');
  v_ordem text := coalesce(nullif(p_ordem, ''), 'recentes');
  v_por int := least(greatest(coalesce(p_por_pagina, 24), 1), 2000);
  v_pagina int := least(greatest(coalesce(p_pagina, 0), 0), 100000);
begin
  perform public.admin_exigir(array['suporte', 'moderacao', 'leitura']);
  if v_filtro not in ('todos', 'ativos', 'inativos', 'premium', 'gratis', 'sem_pet', 'pendencia', 'suspensos') then
    raise exception 'Filtro inválido.';
  end if;
  if v_ordem not in ('recentes', 'uso', 'pets', 'nome') then
    raise exception 'Ordem inválida.';
  end if;
  return (
    with base as (
      select
        u.id,
        coalesce(nullif(trim(p.nome), ''), split_part(u.email, '@', 1), 'Sem nome') as nome,
        u.email::text as email,
        p.cidade,
        coalesce(p.plano, 'gratis') as plano,
        u.created_at as criado_em,
        greatest(u.last_sign_in_at,
          (select max(e.ocorreu_em) from eventos_uso e where e.user_id = u.id and e.evento = 'app_aberto')) as ultimo_uso,
        coalesce(u.banned_until > now(), false) as suspenso,
        (select count(*) from pets pt where pt.tutor_id = u.id and pt.ativo) as n_pets,
        exists (select 1 from admin_members m where m.user_id = u.id and m.ativo) as equipe,
        exists (select 1 from store_members m where m.user_id = u.id and m.active) as lojista,
        array_remove(array[
          case when exists (select 1 from lost_alerts a join pets pt on pt.id = a.pet_id
            where pt.tutor_id = u.id and a.status = 'ativo' and a.expira_em > now()) then 'pet_perdido' end,
          case when exists (select 1 from lgpd_requests l
            where l.user_id = u.id and l.status in ('novo', 'aguardando_confirmacao', 'em_andamento')) then 'lgpd' end,
          case when exists (select 1 from subscriptions s
            where s.tutor_id = u.id and s.status = 'pagamento_falhou' and s.periodo_fim > now()) then 'pagamento' end
        ], null) as pendencias
      from auth.users u
      left join profiles p on p.id = u.id
      where v_busca is null
         or u.email ilike '%' || v_busca || '%'
         or p.nome ilike '%' || v_busca || '%'
         or p.cidade ilike '%' || v_busca || '%'
         or exists (select 1 from pets pt where pt.tutor_id = u.id and pt.ativo and pt.nome ilike '%' || v_busca || '%')
    ),
    contas as (
      select b.*,
        case when b.suspenso then 'suspensa'
             when b.ultimo_uso > now() - interval '30 days' then 'ativa'
             else 'inativa' end as situacao
      from base b
    ),
    filtradas as (
      select c.* from contas c
      where case v_filtro
        when 'ativos' then c.situacao = 'ativa'
        when 'inativos' then c.situacao = 'inativa'
        when 'suspensos' then c.situacao = 'suspensa'
        when 'premium' then c.plano = 'premium'
        when 'gratis' then c.plano <> 'premium'
        when 'sem_pet' then c.n_pets = 0
        when 'pendencia' then cardinality(c.pendencias) > 0
        else true end
    ),
    pagina as (
      select f.*, row_number() over (order by
          case when v_ordem = 'nome' then lower(f.nome) end,
          case when v_ordem = 'uso' then f.ultimo_uso end desc nulls last,
          case when v_ordem = 'pets' then f.n_pets end desc nulls last,
          f.criado_em desc, f.id) as posicao
      from filtradas f
      order by posicao
      limit v_por offset v_pagina * v_por
    )
    select jsonb_build_object(
      'total', (select count(*) from filtradas),
      'pagina', v_pagina,
      'por_pagina', v_por,
      'resumo', (select jsonb_build_object(
        'todos', count(*),
        'ativos', count(*) filter (where situacao = 'ativa'),
        'inativos', count(*) filter (where situacao = 'inativa'),
        'suspensos', count(*) filter (where situacao = 'suspensa'),
        'premium', count(*) filter (where plano = 'premium'),
        'gratis', count(*) filter (where plano <> 'premium'),
        'sem_pet', count(*) filter (where n_pets = 0),
        'pendencia', count(*) filter (where cardinality(pendencias) > 0),
        'novos_30d', count(*) filter (where criado_em > now() - interval '30 days'),
        'pets', coalesce(sum(n_pets), 0)) from contas),
      'itens', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.id, 'nome', g.nome, 'email', g.email, 'cidade', g.cidade, 'plano', g.plano,
        'criado_em', g.criado_em, 'ultimo_uso', g.ultimo_uso, 'situacao', g.situacao,
        'equipe', g.equipe, 'lojista', g.lojista, 'pendencias', to_jsonb(g.pendencias), 'n_pets', g.n_pets,
        'pets', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.nome, 'especie', t.especie,
            'foto', t.foto_url, 'em_memoria', t.em_memoria) order by t.em_memoria, t.criado_em)
          from (select pt.* from pets pt where pt.tutor_id = g.id and pt.ativo
            order by pt.em_memoria, pt.criado_em limit 5) t), '[]'::jsonb)
      ) order by g.posicao) from pagina g), '[]'::jsonb)
    )
  );
end;
$$;

/** Ficha do tutor: cadastro, uso, plano, pets, contagens e o que a equipe já fez. */
create or replace function public.admin_usuario(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_papel text;
begin
  v_papel := public.admin_exigir(array['suporte', 'moderacao', 'leitura']);
  return (
    select jsonb_build_object(
      'id', u.id,
      'nome', coalesce(nullif(trim(p.nome), ''), split_part(u.email, '@', 1), 'Sem nome'),
      'email', u.email,
      'cidade', p.cidade,
      'plano', coalesce(p.plano, 'gratis'),
      'criado_em', u.created_at,
      'ultimo_acesso', u.last_sign_in_at,
      'ultimo_uso', greatest(u.last_sign_in_at,
        (select max(e.ocorreu_em) from eventos_uso e where e.user_id = u.id and e.evento = 'app_aberto')),
      'dias_uso_30d', (select count(distinct (e.ocorreu_em at time zone 'America/Sao_Paulo')::date) from eventos_uso e
        where e.user_id = u.id and e.evento = 'app_aberto' and e.ocorreu_em > now() - interval '30 days'),
      'aparelhos', coalesce((select jsonb_agg(distinct t.plataforma) from push_tokens t where t.tutor_id = u.id and t.ativo), '[]'::jsonb),
      'suspenso', coalesce(u.banned_until > now(), false),
      'equipe', exists (select 1 from admin_members m where m.user_id = u.id and m.ativo),
      'lojista', exists (select 1 from store_members m where m.user_id = u.id and m.active),
      'cortesia_ate', public.cortesia_ate(u.id),
      'assinatura', (select jsonb_build_object('status', s.status, 'ciclo', s.ciclo, 'provedor', s.provedor, 'periodo_fim', s.periodo_fim)
        from subscriptions s where s.tutor_id = u.id
        order by (s.status in ('em_teste', 'ativa', 'pagamento_falhou', 'cancelando') and s.periodo_fim > now()) desc, s.criado_em desc, s.id desc limit 1),
      -- Valores só para quem pode ver o financeiro (17.3).
      'pago_centavos', case when v_papel in ('super', 'leitura') then
        (select coalesce(sum(r.valor_centavos), 0) from receitas r where r.tutor_id = u.id and r.origem = 'premium') end,
      'pets', coalesce((
        select jsonb_agg(jsonb_build_object('id', pt.id, 'nome', pt.nome, 'especie', pt.especie, 'raca', pt.raca,
          'nascimento', pt.nascimento, 'foto', pt.foto_url, 'em_memoria', pt.em_memoria, 'criado_em', pt.criado_em,
          'familia', (select count(*) from pet_members m where m.pet_id = pt.id),
          'perdido', exists (select 1 from lost_alerts a where a.pet_id = pt.id and a.status = 'ativo' and a.expira_em > now())
        ) order by pt.em_memoria, pt.criado_em)
        from pets pt where pt.tutor_id = u.id and pt.ativo
      ), '[]'::jsonb),
      'vacinas', (select count(*) from vaccinations v join pets pt on pt.id = v.pet_id where pt.tutor_id = u.id),
      'lembretes_ativos', (select count(*) from reminders r where r.tutor_id = u.id and r.ativo),
      'remedios', (select count(*) from medications m join pets pt on pt.id = m.pet_id where pt.tutor_id = u.id),
      'documentos', (select count(*) from documentos_saude d where d.tutor_id = u.id),
      'lugares_salvos', (select count(*) from saved_places s where s.user_id = u.id),
      'indicacoes', (select count(*) from sugestoes_lugar s where s.user_id = u.id),
      'alertas_perdido', (select count(*) from lost_alerts a where a.tutor_id = u.id),
      'pedidos_lgpd', coalesce((
        select jsonb_agg(jsonb_build_object('tipo', l.tipo, 'status', l.status, 'criado_em', l.criado_em) order by l.criado_em desc)
        from lgpd_requests l where l.user_id = u.id
      ), '[]'::jsonb),
      'historico', coalesce((
        select jsonb_agg(jsonb_build_object('acao', h.acao, 'motivo', h.motivo, 'por', h.por, 'criado_em', h.criado_em) order by h.criado_em desc)
        from (select a.acao, a.criado_em, nullif(a.detalhes ->> 'motivo', '') as motivo, q.nome as por
          from audit_log a left join profiles q on q.id = a.admin_id
          where a.alvo_tipo = 'usuario' and a.alvo_id = u.id::text
          order by a.criado_em desc limit 10) h
      ), '[]'::jsonb)
    )
    from auth.users u
    left join profiles p on p.id = u.id
    where u.id = p_id
  );
end;
$$;

revoke all on function public.admin_tutores(text, text, text, int, int) from public, anon;
grant execute on function public.admin_tutores(text, text, text, int, int) to authenticated;
revoke all on function public.admin_usuario(uuid) from public, anon;
grant execute on function public.admin_usuario(uuid) to authenticated;

notify pgrst, 'reload schema';
