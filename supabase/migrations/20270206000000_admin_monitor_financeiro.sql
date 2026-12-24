-- Painel admin (BUSINESS.md 4.4): acompanhar o dinheiro num lugar só.
-- Até aqui nada gravava em `receitas` e `subscriptions` só guardava o estado
-- atual, então o painel não sabia quanto entrou nem quem saiu. Agora:
--   1. cada mudança de assinatura vira uma linha em `assinatura_eventos`;
--   2. a revenuecat-webhook lança cada cobrança e reembolso em `receitas`;
--   3. compra de teste da loja (sandbox) fica marcada e não conta como dinheiro;
--   4. admin_monitor e admin_movimentos entregam os números para o painel.

-- ============================================================
-- Histórico das assinaturas
-- ============================================================
alter table public.subscriptions add column if not exists sandbox boolean not null default false;

create table if not exists public.assinatura_eventos (
  id bigint generated always as identity primary key,
  subscription_id uuid references public.subscriptions (id) on delete set null,
  tutor_id uuid references public.profiles (id) on delete set null,
  tipo text not null check (tipo in ('teste_iniciado', 'assinou', 'renovou', 'falhou', 'recuperou', 'cancelou', 'desistiu_cancelar', 'encerrou', 'voltou')),
  provedor text not null,
  ciclo text not null,
  -- Valor do contrato na hora do evento. Zero ou vazio: ainda não tinha pago (teste grátis).
  valor_centavos int,
  motivo text check (char_length(motivo) <= 300),
  sandbox boolean not null default false,
  ocorreu_em timestamptz not null default now()
);
create index if not exists assinatura_eventos_quando on public.assinatura_eventos (ocorreu_em desc);
create index if not exists assinatura_eventos_contrato on public.assinatura_eventos (subscription_id, ocorreu_em desc);
create index if not exists assinatura_eventos_tutor on public.assinatura_eventos (tutor_id);
alter table public.assinatura_eventos enable row level security;
revoke all on public.assinatura_eventos from public, anon, authenticated;
grant all on public.assinatura_eventos to service_role;

-- Num gatilho para valer em qualquer caminho: loja, Asaas, cancelamento pelo app e rotina diária.
create or replace function public.assinatura_historico()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_tipo text; v_antes text; v_quando timestamptz := now();
begin
  if tg_op = 'UPDATE' then
    v_antes := old.status;
    if new.evento_em is distinct from old.evento_em then v_quando := coalesce(new.evento_em, now()); end if;
  else
    v_quando := coalesce(new.evento_em, now());
  end if;

  if v_antes = new.status then
    if new.status = 'ativa' and new.periodo_fim > old.periodo_fim then v_tipo := 'renovou'; end if;
  elsif new.status = 'em_teste' then
    v_tipo := case when v_antes = 'cancelando' then 'desistiu_cancelar' else 'teste_iniciado' end;
  elsif new.status = 'ativa' then
    v_tipo := case
      when v_antes = 'pagamento_falhou' then 'recuperou'
      when v_antes = 'cancelando' and new.periodo_fim > old.periodo_fim then 'renovou'
      when v_antes = 'cancelando' then 'desistiu_cancelar'
      when v_antes in ('cancelada', 'expirada') then 'voltou'
      else 'assinou' end;
  elsif new.status = 'pagamento_falhou' then v_tipo := 'falhou';
  elsif new.status = 'cancelando' then v_tipo := 'cancelou';
  elsif v_antes is null or v_antes not in ('cancelada', 'expirada') then v_tipo := 'encerrou';
  end if;

  if v_tipo is not null then
    insert into public.assinatura_eventos (subscription_id, tutor_id, tipo, provedor, ciclo, valor_centavos, motivo, sandbox, ocorreu_em)
    values (new.id, new.tutor_id, v_tipo, new.provedor, new.ciclo, new.valor_centavos,
            case when v_tipo = 'cancelou' then new.cancelamento_motivo end, new.sandbox, v_quando);
  end if;
  return null;
end;
$$;
revoke all on function public.assinatura_historico() from public, anon, authenticated;
drop trigger if exists subscriptions_historico on public.subscriptions;
create trigger subscriptions_historico after insert or update on public.subscriptions
  for each row execute function public.assinatura_historico();

-- ============================================================
-- Dinheiro que a loja de apps confirmou
-- ============================================================
-- O que sobra depois da comissão da loja e dos impostos, pela estimativa do RevenueCat.
alter table public.receitas add column if not exists liquido_centavos int;

-- Só a revenuecat-webhook chama, depois de assinatura_loja_evento. Repetir o
-- mesmo aviso não lança duas vezes: a transação da loja é única em `receitas`.
-- p_valor_centavos negativo é reembolso.
create or replace function public.assinatura_loja_financeiro(
  p_provedor text, p_referencia text, p_evento_em timestamptz, p_sandbox boolean, p_motivo text default null,
  p_tutor uuid default null, p_transacao text default null, p_valor_centavos int default null,
  p_liquido_centavos int default null, p_pago_em timestamptz default null, p_descricao text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_lancou int := 0;
begin
  if p_provedor not in ('google_play', 'app_store') then raise exception 'Loja inválida.' using errcode = '22023'; end if;
  select s.id into v_id from public.subscriptions s where s.provedor = p_provedor and s.referencia_provedor = p_referencia;
  if v_id is not null then
    update public.subscriptions set sandbox = coalesce(p_sandbox, false) where id = v_id and sandbox is distinct from coalesce(p_sandbox, false);
    update public.assinatura_eventos set sandbox = coalesce(p_sandbox, false)
    where subscription_id = v_id and sandbox is distinct from coalesce(p_sandbox, false);
    if p_motivo is not null then
      update public.assinatura_eventos set motivo = left(p_motivo, 300)
      where subscription_id = v_id and ocorreu_em = p_evento_em and motivo is null;
    end if;
  end if;
  if not coalesce(p_sandbox, false) and p_transacao is not null and coalesce(p_valor_centavos, 0) <> 0 then
    insert into public.receitas (origem, valor_centavos, liquido_centavos, status, pago_em, tutor_id, provedor, referencia, descricao)
    values ('premium', p_valor_centavos, p_liquido_centavos, case when p_valor_centavos < 0 then 'estornado' else 'pago' end,
            coalesce(p_pago_em, p_evento_em, now()), (select p.id from public.profiles p where p.id = p_tutor),
            p_provedor, p_transacao, left(p_descricao, 200))
    on conflict (provedor, referencia) do nothing;
    get diagnostics v_lancou = row_count;
  end if;
  return jsonb_build_object('ok', true, 'lancou', v_lancou = 1);
end;
$$;
revoke all on function public.assinatura_loja_financeiro(text, text, timestamptz, boolean, text, uuid, text, int, int, timestamptz, text) from public, anon, authenticated;
grant execute on function public.assinatura_loja_financeiro(text, text, timestamptz, boolean, text, uuid, text, int, int, timestamptz, text) to service_role;

-- Anual entra na conta mensal dividido por 12.
create or replace function public.valor_por_mes(p_ciclo text, p_centavos int)
returns int language sql immutable set search_path = '' as $$
  select case when p_ciclo = 'anual' then round(coalesce(p_centavos, 0) / 12.0)::int else coalesce(p_centavos, 0) end;
$$;
revoke all on function public.valor_por_mes(text, int) from public, anon, authenticated;

-- ============================================================
-- Números do painel
-- ============================================================
create or replace function public.admin_monitor(p_dias int default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_fuso constant text := 'America/Sao_Paulo';
  v_hoje timestamp := date_trunc('day', now() at time zone v_fuso);
  v_inicio timestamp; v_ini timestamptz; v_ant timestamptz; v_passo text;
begin
  perform public.admin_exigir(array['financeiro', 'leitura']);
  if p_dias is null or p_dias not in (7, 30, 90, 365) then raise exception 'Período inválido.' using errcode = '22023'; end if;
  v_inicio := v_hoje - make_interval(days => p_dias - 1);
  v_ini := v_inicio at time zone v_fuso;
  v_ant := (v_inicio - make_interval(days => p_dias)) at time zone v_fuso;
  v_passo := case when p_dias <= 30 then 'day' when p_dias = 90 then 'week' else 'month' end;

  return jsonb_build_object(
    'dias', p_dias, 'passo', v_passo, 'gerado_em', now(),
    'agora', (
      with c as (
        select s.*, public.valor_por_mes(s.ciclo, s.valor_centavos) as mensal, s.periodo_fim > now() as vale
        from public.subscriptions s
        where not s.sandbox and s.status in ('em_teste', 'ativa', 'pagamento_falhou', 'cancelando')
      )
      select jsonb_build_object(
        'ativas', jsonb_build_object('n', count(*) filter (where vale and status = 'ativa'), 'mensal', coalesce(sum(mensal) filter (where vale and status = 'ativa'), 0)),
        'em_teste', jsonb_build_object('n', count(*) filter (where vale and status = 'em_teste'), 'mensal', 0),
        'falhou', jsonb_build_object('n', count(*) filter (where vale and status = 'pagamento_falhou'), 'mensal', coalesce(sum(mensal) filter (where vale and status = 'pagamento_falhou'), 0)),
        'cancelando', jsonb_build_object('n', count(*) filter (where vale and status = 'cancelando'), 'mensal', coalesce(sum(mensal) filter (where vale and status = 'cancelando'), 0)),
        'anuais', count(*) filter (where vale and status = 'ativa' and ciclo = 'anual'),
        'renovam_7d', jsonb_build_object(
          'n', count(*) filter (where vale and status = 'ativa' and periodo_fim <= now() + interval '7 days'),
          'valor', coalesce(sum(valor_centavos) filter (where vale and status = 'ativa' and periodo_fim <= now() + interval '7 days'), 0)),
        'testes_acabam_7d', count(*) filter (where vale and status = 'em_teste' and periodo_fim <= now() + interval '7 days'),
        'saem_7d', jsonb_build_object(
          'n', count(*) filter (where vale and status = 'cancelando' and periodo_fim <= now() + interval '7 days'),
          'mensal', coalesce(sum(mensal) filter (where vale and status = 'cancelando' and periodo_fim <= now() + interval '7 days'), 0)),
        -- O período acabou e a loja não avisou se renovou ou encerrou.
        'sem_aviso', count(*) filter (where not vale and periodo_fim < now() - interval '1 day')
      ) from c
    ),
    'compras_de_teste', (select count(*) from public.subscriptions where sandbox),
    'periodo', (
      select jsonb_build_object(
        'recebido', coalesce(sum(valor_centavos) filter (where valor_centavos > 0), 0),
        'pagamentos', count(*) filter (where valor_centavos > 0),
        'estornado', coalesce(-sum(valor_centavos) filter (where valor_centavos < 0), 0),
        'estornos', count(*) filter (where valor_centavos < 0),
        'liquido', coalesce(sum(coalesce(liquido_centavos, valor_centavos)), 0),
        -- Sem a comissão informada, o líquido mostrado ainda é o valor cheio.
        'sem_comissao', count(*) filter (where liquido_centavos is null)
      ) from public.receitas where pago_em >= v_ini
    ),
    'anterior', (
      select jsonb_build_object('recebido', coalesce(sum(valor_centavos) filter (where valor_centavos > 0), 0))
      from public.receitas where pago_em >= v_ant and pago_em < v_ini
    ),
    'movimento', (
      select jsonb_build_object(
        'entraram', count(*) filter (where tipo in ('assinou', 'voltou')),
        'entrou_mensal', coalesce(sum(public.valor_por_mes(ciclo, valor_centavos)) filter (where tipo in ('assinou', 'voltou')), 0),
        'sairam', count(*) filter (where tipo = 'encerrou' and valor_centavos > 0),
        'saiu_mensal', coalesce(sum(public.valor_por_mes(ciclo, valor_centavos)) filter (where tipo = 'encerrou'), 0),
        'testes', count(*) filter (where tipo = 'teste_iniciado'),
        'testes_sem_compra', count(*) filter (where tipo = 'encerrou' and coalesce(valor_centavos, 0) = 0),
        'cancelaram', count(*) filter (where tipo = 'cancelou'),
        'falharam', count(*) filter (where tipo = 'falhou'),
        'recuperaram', count(*) filter (where tipo = 'recuperou')
      ) from public.assinatura_eventos where not sandbox and ocorreu_em >= v_ini
    ),
    'serie', (
      select coalesce(jsonb_agg(jsonb_build_object('dia', to_char(b.dia, 'YYYY-MM-DD'), 'recebido', coalesce(r.recebido, 0), 'estornado', coalesce(r.estornado, 0),
        'entraram', coalesce(e.entraram, 0), 'sairam', coalesce(e.sairam, 0)) order by b.dia), '[]'::jsonb)
      from generate_series(date_trunc(v_passo, v_inicio), v_hoje, ('1 ' || v_passo)::interval) as b(dia)
      left join (
        select date_trunc(v_passo, pago_em at time zone v_fuso) as dia,
          sum(valor_centavos) filter (where valor_centavos > 0) as recebido, -sum(valor_centavos) filter (where valor_centavos < 0) as estornado
        from public.receitas where pago_em >= v_ini group by 1) r on r.dia = b.dia
      left join (
        select date_trunc(v_passo, ocorreu_em at time zone v_fuso) as dia,
          count(*) filter (where tipo in ('assinou', 'voltou')) as entraram,
          count(*) filter (where tipo = 'encerrou' and valor_centavos > 0) as sairam
        from public.assinatura_eventos where not sandbox and ocorreu_em >= v_ini group by 1) e on e.dia = b.dia
    ),
    -- Pix dos pedidos nas lojas parceiras: passa pelo PetLive, mas não é receita dele.
    'pix_lojas', (
      select jsonb_build_object(
        'pago', coalesce(sum(amount_cents) filter (where status = 'pago'), 0), 'pagos', count(*) filter (where status = 'pago'),
        'aberto', coalesce(sum(amount_cents) filter (where status in ('criando', 'pendente') and expires_at > now()), 0),
        'abertos', count(*) filter (where status in ('criando', 'pendente') and expires_at > now()),
        'perdidos', count(*) filter (where status in ('expirado', 'cancelado') or (status in ('criando', 'pendente') and expires_at <= now())),
        'devolver', coalesce(sum(amount_cents) filter (where status = 'estorno_pendente'), 0), 'a_devolver', count(*) filter (where status = 'estorno_pendente'),
        'devolvido', coalesce(sum(amount_cents) filter (where status = 'estornado'), 0)
      ) from public.payments where criado_em >= v_ini or status = 'estorno_pendente'
    )
  );
end;
$$;
revoke all on function public.admin_monitor(int) from public, anon;
grant execute on function public.admin_monitor(int) to authenticated;

-- Extrato: o que entrou, voltou, falhou e saiu, do mais novo ao mais antigo.
-- Assinou, renovou e recuperou aparecem pela cobrança em si, para não repetir.
create or replace function public.admin_movimentos(p_dias int default 30, p_grupo text default null, p_pagina int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_ini timestamptz; v_por constant int := 20;
begin
  perform public.admin_exigir(array['financeiro', 'leitura']);
  if p_dias is null or p_dias not in (7, 30, 90, 365) then raise exception 'Período inválido.' using errcode = '22023'; end if;
  if p_grupo is not null and p_grupo not in ('entradas', 'estornos', 'falhas', 'saidas', 'testes') then raise exception 'Grupo inválido.' using errcode = '22023'; end if;
  if p_pagina is null or p_pagina < 0 or p_pagina > 100000 then raise exception 'Página inválida.' using errcode = '22023'; end if;
  v_ini := (date_trunc('day', now() at time zone 'America/Sao_Paulo') - make_interval(days => p_dias - 1)) at time zone 'America/Sao_Paulo';
  return (
    with tudo as (
      select 'r' || r.id as id, case when r.valor_centavos < 0 then 'estornos' else 'entradas' end as grupo,
        case when r.valor_centavos < 0 then 'reembolso' else 'cobranca' end as tipo,
        r.valor_centavos as valor, r.liquido_centavos as liquido, r.descricao, null::text as ciclo, null::text as motivo, r.provedor, r.tutor_id, r.pago_em as quando
      from public.receitas r where r.pago_em >= v_ini
      union all
      select 'e' || e.id, case when e.tipo = 'falhou' then 'falhas' when e.tipo in ('teste_iniciado') then 'testes' else 'saidas' end,
        e.tipo, nullif(e.valor_centavos, 0), null, null, e.ciclo, e.motivo, e.provedor, e.tutor_id, e.ocorreu_em
      from public.assinatura_eventos e
      where not e.sandbox and e.ocorreu_em >= v_ini and e.tipo in ('teste_iniciado', 'falhou', 'cancelou', 'desistiu_cancelar', 'encerrou')
    ), pagina as (
      select t.*, coalesce(p.nome, p.email) as tutor from tudo t left join public.profiles p on p.id = t.tutor_id
      where p_grupo is null or t.grupo = p_grupo
      order by t.quando desc, t.id desc limit v_por offset p_pagina * v_por
    )
    select jsonb_build_object(
      'por_pagina', v_por, 'pagina', p_pagina,
      'total', (select count(*) from tudo where p_grupo is null or grupo = p_grupo),
      'grupos', (select jsonb_build_object('entradas', count(*) filter (where grupo = 'entradas'), 'estornos', count(*) filter (where grupo = 'estornos'),
        'falhas', count(*) filter (where grupo = 'falhas'), 'saidas', count(*) filter (where grupo = 'saidas'), 'testes', count(*) filter (where grupo = 'testes')) from tudo),
      'itens', coalesce((select jsonb_agg(to_jsonb(x) - 'tutor_id' order by x.quando desc, x.id desc) from pagina x), '[]'::jsonb))
  );
end;
$$;
revoke all on function public.admin_movimentos(int, text, int) from public, anon;
grant execute on function public.admin_movimentos(int, text, int) to authenticated;

-- Lista de contratos: ganha o valor por situação e a marca de compra de teste.
create or replace function public.admin_assinaturas(
  p_busca text default null, p_status text default null, p_ciclo text default null,
  p_provedor text default null, p_pagina integer default 0
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_resultado jsonb;
begin
  perform public.admin_exigir(array['financeiro','leitura']);
  if p_status is not null and p_status not in ('em_teste','ativa','pagamento_falhou','cancelando','cancelada','expirada') then
    raise exception 'Status inválido.';
  end if;
  if p_ciclo is not null and p_ciclo not in ('mensal','anual') then raise exception 'Ciclo inválido.'; end if;
  if p_provedor is not null and p_provedor not in ('asaas','google_play','app_store') then raise exception 'Provedor inválido.'; end if;
  if p_pagina is null or p_pagina<0 or p_pagina>100000 then raise exception 'Página inválida.'; end if;
  if char_length(coalesce(p_busca,''))>120 then raise exception 'Busca muito longa.'; end if;
  with base as (
    select s.id,s.tutor_id,p.nome,p.email,p.plano,s.ciclo,s.provedor,
      s.status as status_registrado,
      case when s.periodo_fim<=now() and s.status in ('em_teste','ativa','pagamento_falhou','cancelando') then 'expirada' else s.status end as status,
      s.periodo_inicio,s.periodo_fim,s.forma_pagamento,s.valor_centavos,s.criado_em,s.sandbox,
      coalesce(s.cancelamento_motivo,(select e.motivo from public.assinatura_eventos e
        where e.subscription_id=s.id and e.tipo in ('cancelou','encerrou') and e.motivo is not null and s.status in ('cancelando','cancelada','expirada')
        order by e.ocorreu_em desc,e.id desc limit 1)) as cancelamento_motivo
    from public.subscriptions s join public.profiles p on p.id=s.tutor_id
  ), filtrados as (
    select * from base where
      (p_status is null or status=p_status) and (p_ciclo is null or ciclo=p_ciclo)
      and (p_provedor is null or provedor=p_provedor)
      and (nullif(btrim(p_busca),'') is null
        or position(lower(btrim(p_busca)) in lower(coalesce(nome,'')))>0
        or position(lower(btrim(p_busca)) in lower(coalesce(email,'')))>0)
  ), pagina as (
    select * from filtrados order by criado_em desc,id desc limit 25 offset (p_pagina*25)
  ) select jsonb_build_object(
    'total',(select count(*) from filtrados),'pagina',p_pagina,'por_pagina',25,
    -- O resumo é dinheiro de verdade: compra de teste da loja fica de fora.
    'resumo',(select jsonb_build_object(
      'ativas',count(*) filter (where status='ativa'),
      'em_teste',count(*) filter (where status='em_teste'),
      'pagamento_falhou',count(*) filter (where status='pagamento_falhou'),
      'cancelando',count(*) filter (where status='cancelando'),
      'canceladas',count(*) filter (where status='cancelada'),
      'expiradas',count(*) filter (where status='expirada')) from base where not sandbox),
    'mensal',(select jsonb_build_object(
      'ativas',coalesce(sum(public.valor_por_mes(ciclo,valor_centavos)) filter (where status='ativa'),0),
      'pagamento_falhou',coalesce(sum(public.valor_por_mes(ciclo,valor_centavos)) filter (where status='pagamento_falhou'),0),
      'cancelando',coalesce(sum(public.valor_por_mes(ciclo,valor_centavos)) filter (where status='cancelando'),0)) from base where not sandbox),
    'compras_de_teste',(select count(*) from base where sandbox),
    'itens',coalesce((select jsonb_agg(to_jsonb(x) order by x.criado_em desc,x.id desc) from pagina x),'[]'::jsonb)
  ) into v_resultado;
  return v_resultado;
end;
$$;
revoke all on function public.admin_assinaturas(text,text,text,text,integer) from public,anon;
grant execute on function public.admin_assinaturas(text,text,text,text,integer) to authenticated;

notify pgrst, 'reload schema';
