-- Painel admin: Limites do plano grátis e Premium cortesia (BUSINESS.md 4.4).
--   1. Limites: a equipe liga, desliga e muda os números pelo painel, vendo
--      antes quantas contas seriam afetadas. Continua DESLIGADO aqui.
--   2. Cortesia: Premium de graça por um prazo, com motivo e registro de quem
--      deu. Não passa pela loja, não é dinheiro e não entra no Financeiro.
-- O plano da conta passa a seguir assinatura OU cortesia vigente: um aviso da
-- loja não derruba a cortesia, e o fim da cortesia não derruba quem assina.

-- ============================================================
-- Limites do plano grátis
-- ============================================================
alter table public.plano_limites_config
  add column if not exists versao int not null default 0,
  add column if not exists atualizado_em timestamptz;

-- p_pets e p_documentos simulam outros números sem salvar nada.
create or replace function public.admin_limites(p_pets int default null, p_documentos int default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c public.plano_limites_config; v_pets int; v_docs int;
begin
  perform public.admin_exigir(array['financeiro', 'leitura']);
  select * into c from public.plano_limites_config where id;
  v_pets := coalesce(p_pets, c.pets_gratis);
  v_docs := coalesce(p_documentos, c.documentos_gratis);
  if v_pets not between 1 and 20 then raise exception 'Escolha de 1 a 20 pets.' using errcode = '22023'; end if;
  if v_docs not between 1 and 100 then raise exception 'Escolha de 1 a 100 documentos.' using errcode = '22023'; end if;
  return (
    with contas as (
      select p.id, p.plano = 'premium' as premium,
        (select count(*) from public.pets t where t.tutor_id = p.id and not coalesce(t.em_memoria, false)) as pets,
        (select count(*) from public.documentos_saude d where d.tutor_id = p.id) as docs
      from public.profiles p
    )
    select jsonb_build_object(
      'ativo', c.ativo, 'pets_gratis', c.pets_gratis, 'documentos_gratis', c.documentos_gratis, 'versao', c.versao, 'atualizado_em', c.atualizado_em,
      'simulado', jsonb_build_object('pets', v_pets, 'documentos', v_docs),
      'contas_gratis', count(*) filter (where not premium),
      'contas_premium', count(*) filter (where premium),
      -- Passaram do limite: os pets a mais ficam só em leitura.
      'pets_contas', count(*) filter (where not premium and pets > v_pets),
      'pets_leitura', coalesce(sum(pets - v_pets) filter (where not premium and pets > v_pets), 0),
      -- Chegaram ao limite: não adicionam mais, mas o que têm continua igual.
      'pets_no_limite', count(*) filter (where not premium and pets = v_pets),
      'documentos_contas', count(*) filter (where not premium and docs >= v_docs),
      'afetadas', count(*) filter (where not premium and (pets >= v_pets or docs >= v_docs)),
      -- Sem nenhuma compra confirmada, ligar o limite deixa a pessoa sem saída.
      'compra_confirmada', exists (select 1 from public.subscriptions s where s.provedor in ('google_play', 'app_store'))
    ) from contas
  );
end;
$$;

-- Só super: muda o app de todo mundo na hora.
create or replace function public.admin_limites_salvar(p_ativo boolean, p_pets int, p_documentos int, p_versao int)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.plano_limites_config;
begin
  perform public.admin_exigir(array[]::text[]);
  if p_ativo is null then raise exception 'Diga se os limites ficam ligados.' using errcode = '22023'; end if;
  if p_pets is null or p_pets not between 1 and 20 then raise exception 'Escolha de 1 a 20 pets.' using errcode = '22023'; end if;
  if p_documentos is null or p_documentos not between 1 and 100 then raise exception 'Escolha de 1 a 100 documentos.' using errcode = '22023'; end if;
  select * into c from public.plano_limites_config where id for update;
  if c.versao is distinct from p_versao then raise exception 'Outra pessoa mudou os limites. Atualize a tela e confira.' using errcode = '40001'; end if;
  update public.plano_limites_config
    set ativo = p_ativo, pets_gratis = p_pets, documentos_gratis = p_documentos, versao = versao + 1, atualizado_em = now()
  where id;
  perform public.admin_registrar(
    case when p_ativo and not c.ativo then 'ligou os limites do plano grátis' when c.ativo and not p_ativo then 'desligou os limites do plano grátis' else 'mudou os limites do plano grátis' end,
    'limites', format('%s pets e %s documentos', p_pets, p_documentos),
    jsonb_build_object('antes', jsonb_build_object('ativo', c.ativo, 'pets', c.pets_gratis, 'documentos', c.documentos_gratis),
      'depois', jsonb_build_object('ativo', p_ativo, 'pets', p_pets, 'documentos', p_documentos)));
end;
$$;

-- ============================================================
-- Premium cortesia
-- ============================================================
create table if not exists public.premium_cortesias (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.profiles (id) on delete cascade,
  tipo text not null check (tipo in ('teste', 'parceiro', 'compensacao', 'outro')),
  motivo text not null check (char_length(motivo) between 3 and 300),
  inicio timestamptz not null default now(),
  fim timestamptz not null check (fim > inicio),
  concedida_por uuid references auth.users (id) on delete set null,
  -- Preenchido quando o prazo acaba (rotina) ou quando a equipe encerra antes.
  encerrada_em timestamptz,
  encerrada_por uuid references auth.users (id) on delete set null
);
create unique index if not exists premium_cortesias_uma_aberta on public.premium_cortesias (tutor_id) where encerrada_em is null;
create index if not exists premium_cortesias_lista on public.premium_cortesias (inicio desc);
alter table public.premium_cortesias enable row level security;
revoke all on public.premium_cortesias from public, anon, authenticated;
grant all on public.premium_cortesias to service_role;

create or replace function public.cortesia_ate(p_tutor uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select c.fim from public.premium_cortesias c where c.tutor_id = p_tutor and c.encerrada_em is null and c.fim > now();
$$;

-- Deixa o plano de acordo com a assinatura e a cortesia. Devolve o plano que ficou.
create or replace function public.premium_sincronizar(p_tutor uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_plano text;
begin
  v_plano := case when (public.assinatura_vigente(p_tutor)).id is not null or public.cortesia_ate(p_tutor) is not null then 'premium' else 'gratis' end;
  update public.profiles set plano = v_plano where id = p_tutor and plano is distinct from v_plano;
  return v_plano;
end;
$$;
revoke all on function public.cortesia_ate(uuid), public.premium_sincronizar(uuid) from public, anon, authenticated;

create or replace function public.admin_cortesia_conceder(p_tutor uuid, p_dias int, p_tipo text, p_motivo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_fim timestamptz; v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  perform public.admin_exigir(array['financeiro']);
  if p_dias is null or p_dias not between 1 and 365 then raise exception 'Escolha de 1 a 365 dias.' using errcode = '22023'; end if;
  if p_tipo is null or p_tipo not in ('teste', 'parceiro', 'compensacao', 'outro') then raise exception 'Escolha o tipo da cortesia.' using errcode = '22023'; end if;
  if char_length(v_motivo) not between 3 and 300 then raise exception 'Escreva o motivo, de 3 a 300 letras.' using errcode = '22023'; end if;
  perform 1 from public.profiles where id = p_tutor for update;
  if not found then raise exception 'Conta não encontrada.' using errcode = '22023'; end if;
  if (public.assinatura_vigente(p_tutor)).id is not null then
    raise exception 'Esta pessoa já tem uma assinatura. A cortesia não pausa a cobrança da loja.' using errcode = '22023';
  end if;
  if public.cortesia_ate(p_tutor) is not null then
    raise exception 'Esta pessoa já tem uma cortesia ativa. Use Prorrogar.' using errcode = '22023';
  end if;
  -- Uma cortesia vencida que a rotina ainda não fechou não impede a nova.
  update public.premium_cortesias set encerrada_em = fim where tutor_id = p_tutor and encerrada_em is null;
  v_fim := now() + make_interval(days => p_dias);
  insert into public.premium_cortesias (tutor_id, tipo, motivo, fim, concedida_por)
  values (p_tutor, p_tipo, v_motivo, v_fim, auth.uid()) returning id into v_id;
  perform public.premium_sincronizar(p_tutor);
  insert into public.notification_log (user_id, type, title, body, deep_link)
  values (p_tutor, 'sistema', 'Você ganhou o Premium',
    'Seu Premium está liberado até ' || to_char(v_fim at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') || ', sem nenhuma cobrança.', '/premium');
  perform public.admin_registrar('deu Premium cortesia', 'usuario', p_tutor::text, jsonb_build_object('dias', p_dias, 'tipo', p_tipo, 'motivo', v_motivo, 'fim', v_fim));
  return jsonb_build_object('id', v_id, 'fim', v_fim);
end;
$$;

create or replace function public.admin_cortesia_prorrogar(p_id uuid, p_dias int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.premium_cortesias; v_fim timestamptz;
begin
  perform public.admin_exigir(array['financeiro']);
  if p_dias is null or p_dias not between 1 and 365 then raise exception 'Escolha de 1 a 365 dias.' using errcode = '22023'; end if;
  select * into c from public.premium_cortesias where id = p_id for update;
  if c.id is null or c.encerrada_em is not null or c.fim <= now() then raise exception 'Esta cortesia já terminou. Dê uma nova.' using errcode = '22023'; end if;
  v_fim := c.fim + make_interval(days => p_dias);
  if v_fim > now() + interval '366 days' then raise exception 'A cortesia pode ir até 1 ano a partir de hoje.' using errcode = '22023'; end if;
  update public.premium_cortesias set fim = v_fim where id = p_id;
  perform public.admin_registrar('prorrogou a cortesia', 'usuario', c.tutor_id::text, jsonb_build_object('dias', p_dias, 'fim', v_fim));
  return jsonb_build_object('id', p_id, 'fim', v_fim);
end;
$$;

create or replace function public.admin_cortesia_encerrar(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.premium_cortesias;
begin
  perform public.admin_exigir(array['financeiro']);
  select * into c from public.premium_cortesias where id = p_id for update;
  if c.id is null or c.encerrada_em is not null then raise exception 'Esta cortesia já terminou.' using errcode = '22023'; end if;
  update public.premium_cortesias set encerrada_em = now(), encerrada_por = auth.uid() where id = p_id;
  if public.premium_sincronizar(c.tutor_id) = 'gratis' then
    insert into public.notification_log (user_id, type, title, body, deep_link)
    values (c.tutor_id, 'sistema', 'Seu Premium terminou', 'Você continua com o plano grátis e seus dados ficam guardados. Assine quando quiser.', '/premium');
  end if;
  perform public.admin_registrar('encerrou a cortesia', 'usuario', c.tutor_id::text, jsonb_build_object('terminaria_em', c.fim));
end;
$$;

create or replace function public.admin_cortesias(p_situacao text default null, p_pagina int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_por constant int := 25;
begin
  perform public.admin_exigir(array['financeiro', 'suporte', 'leitura']);
  if p_situacao is not null and p_situacao not in ('ativa', 'terminou') then raise exception 'Situação inválida.' using errcode = '22023'; end if;
  if p_pagina is null or p_pagina not between 0 and 100000 then raise exception 'Página inválida.' using errcode = '22023'; end if;
  return (
    with base as (
      select c.id, c.tutor_id, coalesce(p.nome, split_part(u.email, '@', 1)) as nome, u.email, c.tipo, c.motivo, c.inicio, c.fim, c.encerrada_em,
        case when c.encerrada_em is null and c.fim > now() then 'ativa' else 'terminou' end as situacao,
        c.encerrada_por is not null as encerrada_antes,
        coalesce(q.nome, split_part(a.email, '@', 1)) as por,
        -- Pagou de verdade depois de ganhar a cortesia.
        exists (select 1 from public.assinatura_eventos e where e.tutor_id = c.tutor_id and not e.sandbox and e.valor_centavos > 0
          and e.tipo in ('assinou', 'renovou', 'voltou') and e.ocorreu_em > c.inicio) as assinou
      from public.premium_cortesias c
      join public.profiles p on p.id = c.tutor_id
      left join auth.users u on u.id = c.tutor_id
      left join auth.users a on a.id = c.concedida_por
      left join public.profiles q on q.id = c.concedida_por
    ), pagina as (
      select * from base where p_situacao is null or situacao = p_situacao order by (situacao = 'ativa') desc, case when situacao = 'ativa' then fim end, inicio desc, id
      limit v_por offset p_pagina * v_por
    )
    select jsonb_build_object(
      'por_pagina', v_por, 'pagina', p_pagina,
      'total', (select count(*) from base where p_situacao is null or situacao = p_situacao),
      'resumo', (select jsonb_build_object('ativas', count(*) filter (where situacao = 'ativa'), 'terminaram', count(*) filter (where situacao = 'terminou'),
        'acabam_7d', count(*) filter (where situacao = 'ativa' and fim <= now() + interval '7 days'),
        'assinaram', count(distinct tutor_id) filter (where assinou), 'pessoas', count(distinct tutor_id)) from base),
      -- Premium ligado direto no banco, sem assinatura nem cortesia: não tem prazo para acabar.
      'sem_prazo', (select count(*) from public.profiles p where p.plano = 'premium' and (public.assinatura_vigente(p.id)).id is null and public.cortesia_ate(p.id) is null),
      'itens', coalesce((select jsonb_agg(to_jsonb(x) order by (x.situacao = 'ativa') desc, case when x.situacao = 'ativa' then x.fim end, x.inicio desc, x.id) from pagina x), '[]'::jsonb))
  );
end;
$$;

revoke all on function public.admin_limites(int, int), public.admin_limites_salvar(boolean, int, int, int), public.admin_cortesias(text, int),
  public.admin_cortesia_conceder(uuid, int, text, text), public.admin_cortesia_prorrogar(uuid, int), public.admin_cortesia_encerrar(uuid) from public, anon;
grant execute on function public.admin_limites(int, int), public.admin_limites_salvar(boolean, int, int, int), public.admin_cortesias(text, int),
  public.admin_cortesia_conceder(uuid, int, text, text), public.admin_cortesia_prorrogar(uuid, int), public.admin_cortesia_encerrar(uuid) to authenticated;

-- ============================================================
-- Quem já mexia no plano passa a respeitar a cortesia
-- ============================================================
-- Roda de hora em hora (petlive-assinaturas-encerrar): fim do período pago e das cortesias.
create or replace function public.assinaturas_encerrar()
returns int language plpgsql security definer set search_path = '' as $$
declare r record; v int := 0;
begin
  for r in update public.subscriptions set status = 'cancelada', atualizado_em = now()
           where status = 'cancelando' and periodo_fim <= now() returning tutor_id loop
    if public.premium_sincronizar(r.tutor_id) = 'gratis' then
      insert into public.notification_log (user_id, type, title, body, deep_link)
      values (r.tutor_id, 'sistema', 'Seu Premium terminou', 'Você continua com o plano grátis. Pode assinar de novo quando quiser.', '/premium');
    end if;
    v := v + 1;
  end loop;
  for r in update public.premium_cortesias set encerrada_em = now()
           where encerrada_em is null and fim <= now() returning tutor_id loop
    if public.premium_sincronizar(r.tutor_id) = 'gratis' then
      insert into public.notification_log (user_id, type, title, body, deep_link)
      values (r.tutor_id, 'sistema', 'Seu Premium de presente terminou', 'Você continua com o plano grátis e seus dados ficam guardados. Assine quando quiser.', '/premium');
    end if;
    v := v + 1;
  end loop;
  return v;
end;
$$;

create or replace function public.assinatura_loja_evento(
  p_tutor uuid, p_provedor text, p_referencia text, p_status text,
  p_inicio timestamptz, p_fim timestamptz, p_valor_centavos int, p_evento_em timestamptz, p_ciclo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s subscriptions; v_plano text; v_ciclo text;
begin
  if p_ciclo is not null and p_ciclo not in ('mensal', 'anual') then raise exception 'Ciclo inválido.' using errcode = '22023'; end if;
  -- O webhook informa o ciclo pelo produto da loja. Sem ele, um período pago de mais de 45 dias é anual;
  -- o teste grátis tem poucos dias e não diz nada sobre o ciclo.
  v_ciclo := coalesce(p_ciclo, case when p_status <> 'em_teste' then case when p_fim - p_inicio > interval '45 days' then 'anual' else 'mensal' end end);
  if p_provedor not in ('google_play', 'app_store') then raise exception 'Loja inválida.' using errcode = '22023'; end if;
  if p_status not in ('em_teste', 'ativa', 'pagamento_falhou', 'cancelando', 'cancelada', 'expirada') then
    raise exception 'Estado inválido.' using errcode = '22023';
  end if;
  if not exists (select 1 from profiles where id = p_tutor) then return jsonb_build_object('ok', false, 'motivo', 'tutor_desconhecido'); end if;

  select * into s from subscriptions where provedor = p_provedor and referencia_provedor = p_referencia for update;
  if s.id is not null and s.evento_em is not null and p_evento_em < s.evento_em then
    return jsonb_build_object('ok', true, 'ignorado', 'evento_antigo');
  end if;
  if s.id is null then
    insert into subscriptions (tutor_id, provedor, referencia_provedor, ciclo, status, periodo_inicio, periodo_fim, forma_pagamento, valor_centavos, evento_em)
    values (p_tutor, p_provedor, p_referencia, coalesce(v_ciclo, 'mensal'), p_status, p_inicio, greatest(p_fim, p_inicio + interval '1 minute'), 'loja_apps', p_valor_centavos, p_evento_em);
  else
    update subscriptions set tutor_id = p_tutor, status = p_status, ciclo = coalesce(v_ciclo, ciclo), periodo_inicio = least(periodo_inicio, p_inicio),
      periodo_fim = greatest(p_fim, least(periodo_inicio, p_inicio) + interval '1 minute'),
      valor_centavos = coalesce(p_valor_centavos, valor_centavos), evento_em = p_evento_em, atualizado_em = now()
    where id = s.id;
  end if;

  -- Vigente libera, encerrada volta ao grátis (outra assinatura ou uma cortesia vigente mantém).
  v_plano := public.premium_sincronizar(p_tutor);
  if v_plano = 'gratis' and p_status in ('expirada', 'cancelada') then
    insert into notification_log (user_id, type, title, body, deep_link)
    values (p_tutor, 'sistema', 'Seu Premium terminou', 'Você continua com o plano grátis e seus dados ficam guardados. Assine quando quiser.', '/premium');
  end if;
  return jsonb_build_object('ok', true, 'plano', v_plano);
end;
$$;

-- O app mostra até quando vai a cortesia.
create or replace function public.minha_assinatura(p_tutor uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_plano text; v_assinatura jsonb; v_provedor text;
begin
  if auth.uid() is null or auth.uid() is distinct from p_tutor then
    raise exception 'Sua conta mudou. Abra esta tela novamente.';
  end if;
  select plano into v_plano from public.profiles where id=p_tutor;
  if not found then raise exception 'Perfil indisponível.'; end if;
  select jsonb_build_object('id',s.id,'ciclo',s.ciclo,'status',s.status,
    'periodo_inicio',s.periodo_inicio,'periodo_fim',s.periodo_fim,
    'forma_pagamento',s.forma_pagamento,'valor_centavos',s.valor_centavos,'moeda',s.moeda,
    'provedor',s.provedor), s.provedor
  into v_assinatura, v_provedor from public.subscriptions s where tutor_id=p_tutor
  order by (s.status in ('em_teste','ativa','pagamento_falhou','cancelando') and s.periodo_fim>now()) desc,
    s.criado_em desc,s.id desc limit 1;
  return jsonb_build_object('plano',v_plano,'assinatura',v_assinatura,
    'gestao_disponivel', coalesce(v_provedor = 'asaas', false),
    'cortesia_ate', public.cortesia_ate(p_tutor));
end;
$$;

-- Contas: pagante é quem tem assinatura; Premium sem pagar vira um filtro à parte.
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
        'pagantes', (select count(*) from contas where coalesce(pagando, false)),
        'cortesia', (select count(*) from contas where plano = 'premium' and not coalesce(pagando, false)),
        'sem_pet', (select count(*) from contas where jsonb_array_length(pets) = 0),
        'pets', (select coalesce(sum(jsonb_array_length(pets)), 0) from contas)
      ),
      'contas', coalesce((
        select jsonb_agg(linha) from (
          select jsonb_build_object(
            'id', c.id, 'nome', c.nome, 'email', c.email, 'plano', c.plano,
            'criado_em', c.criado_em, 'ultimo_login', c.ultimo_login, 'ultimo_uso', c.ultimo_uso,
            'situacao', c.situacao, 'pagando', coalesce(c.pagando, false), 'pets', c.pets, 'cortesia_ate', public.cortesia_ate(c.id),
            'assinatura', case when c.ass is null then null else jsonb_build_object(
              'status', (c.ass).status, 'ciclo', (c.ass).ciclo, 'provedor', (c.ass).provedor,
              'forma_pagamento', (c.ass).forma_pagamento, 'valor_centavos', (c.ass).valor_centavos,
              'periodo_fim', (c.ass).periodo_fim) end
          ) as linha
          from contas c
          where case v_filtro
            when 'pagantes' then coalesce(c.pagando, false)
            when 'cortesia' then c.plano = 'premium' and not coalesce(c.pagando, false)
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

notify pgrst, 'reload schema';
