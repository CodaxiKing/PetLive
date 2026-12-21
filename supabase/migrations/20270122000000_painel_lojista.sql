-- Painel do lojista (BUSINESS.md 20.6): o modelo de negócio da conta e tudo que
-- a loja lê e edita pelo site ou pelo app do lojista. As tabelas da loja seguem
-- fechadas; o acesso é só por estas funções, que conferem a equipe da loja.
--
-- Modelo de negócio (perguntado no primeiro login, mudado em Minha conta):
--   porte  = 'unica' (uma loja), 'rede' (mais de uma) ou 'autonomo' (sem loja física)
--   ramos  = o que a conta vende, com os mesmos códigos de stores.kind
-- O porte define quantas lojas a conta pode ter; os ramos ligam os menus.

create table if not exists public.lojista_contas (
  user_id uuid primary key references auth.users (id) on delete cascade,
  porte text not null check (porte in ('unica', 'rede', 'autonomo')),
  ramos text[] not null check (cardinality(ramos) between 1 and 7
    and ramos <@ array['petshop', 'clinica', 'banho_tosa', 'creche', 'hotel', 'passeador', 'outro']),
  definido_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.lojista_contas enable row level security;
revoke all on public.lojista_contas from public, anon, authenticated;

create or replace function public.lojista_limite_lojas(p_porte text)
returns int language sql immutable as $$
  select case p_porte when 'rede' then 5 when 'unica' then 1 when 'autonomo' then 1 else 5 end;
$$;

create or replace function public.lojista_conta()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c lojista_contas; v_proprias int;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  select * into c from lojista_contas where user_id = auth.uid();
  -- Mesma conta que loja_criar faz para o limite (inclui loja em que o dono está inativo).
  select count(*) into v_proprias from store_members where user_id = auth.uid() and role = 'owner';
  return jsonb_build_object('definido', c.user_id is not null, 'porte', c.porte, 'ramos', coalesce(to_jsonb(c.ramos), '[]'::jsonb),
    'limite_lojas', public.lojista_limite_lojas(c.porte), 'lojas_proprias', v_proprias);
end;
$$;

create or replace function public.lojista_modelo_salvar(p_porte text, p_ramos text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_ramos text[]; v_proprias int;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  if p_porte is null or p_porte not in ('unica', 'rede', 'autonomo') then raise exception 'Escolha o tamanho do negócio.' using errcode = '22023'; end if;
  select array_agg(distinct x order by x) into v_ramos from unnest(coalesce(p_ramos, '{}')) x;
  if coalesce(cardinality(v_ramos), 0) = 0 then raise exception 'Escolha pelo menos um tipo de negócio.' using errcode = '22023'; end if;
  if not v_ramos <@ array['petshop', 'clinica', 'banho_tosa', 'creche', 'hotel', 'passeador', 'outro'] then
    raise exception 'Tipo de negócio inválido.' using errcode = '22023';
  end if;
  select count(*) into v_proprias from store_members where user_id = auth.uid() and role = 'owner';
  if v_proprias > public.lojista_limite_lojas(p_porte) then
    raise exception 'Esta conta tem % lojas. Para mudar o modelo, fique com uma loja só ou fale com o suporte.', v_proprias
      using errcode = '23514', hint = 'modelo_limite';
  end if;
  insert into lojista_contas (user_id, porte, ramos) values (auth.uid(), p_porte, v_ramos)
  on conflict (user_id) do update set porte = excluded.porte, ramos = excluded.ramos, atualizado_em = now();
  return public.lojista_conta();
end;
$$;

-- O limite de lojas por conta passa a seguir o modelo de negócio. Conta sem
-- modelo definido (cadastro antigo ou pelo app) continua com o limite de 5.
create or replace function public.loja_criar(p_nome text, p_kind text, p_oferece text, p_documento text, p_responsavel text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_doc text := regexp_replace(coalesce(p_documento, ''), '\D', '', 'g'); v_porte text; v_limite int;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_nome, ''))) < 2 then raise exception 'Informe o nome da loja.' using errcode = '22023'; end if;
  if not public.documento_valido(v_doc) then raise exception 'CNPJ ou CPF inválido.' using errcode = '22023'; end if;
  select porte into v_porte from lojista_contas where user_id = auth.uid();
  v_limite := public.lojista_limite_lojas(v_porte);
  if (select count(*) from store_members where user_id = auth.uid() and role = 'owner') >= v_limite then
    if v_porte in ('unica', 'autonomo') then
      raise exception 'Seu modelo de negócio é de uma loja só. Mude para mais de uma loja em Minha conta para cadastrar outra.'
        using errcode = '23514', hint = 'modelo';
    end if;
    raise exception 'Limite de lojas por conta atingido. Fale com o suporte.' using errcode = '23514';
  end if;
  insert into stores (name, kind, oferece, documento, responsavel, status, criado_por)
  values (btrim(p_nome), coalesce(p_kind, 'petshop'), coalesce(p_oferece, 'ambos'), v_doc, nullif(btrim(coalesce(p_responsavel, '')), ''), 'rascunho', auth.uid())
  returning id into v_id;
  insert into store_members (store_id, user_id, role) values (v_id, auth.uid(), 'owner');
  return v_id;
end;
$$;

-- A lista de lojas da conta passa a dizer o tipo e o que cada uma oferece,
-- que é de onde o painel tira os menus.
create or replace function public.minhas_lojas()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'status', s.status, 'motivo_status', s.motivo_status,
                                               'role', m.role, 'kind', s.kind, 'oferece', s.oferece, 'checklist', public.loja_checklist(s.id),
                                               'lugar_pendente', exists (select 1 from store_place_claims c where c.store_id = s.id and c.status = 'pendente'))
                    order by s.criado_em), '[]'::jsonb)
  from store_members m join stores s on s.id = m.store_id where m.user_id = auth.uid() and m.active;
$$;

-- ============================================================
-- Visão da loja
-- ============================================================
create or replace function public.loja_papel(p_store uuid)
returns text language sql stable security definer set search_path = public as $$
  select m.role from store_members m where m.store_id = p_store and m.user_id = auth.uid() and m.active;
$$;

-- Números do painel. Faturamento só para dono e gerente.
create or replace function public.loja_numeros(p_store uuid, p_com_valores boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'aguardando', (select count(*) from requests r where r.store_id = p_store and r.status = 'enviada'),
    'abertos', (select count(*) from requests r where r.store_id = p_store and r.status in ('confirmada', 'pronta', 'em_entrega', 'em_andamento')),
    'hoje', (select count(*) from requests r where r.store_id = p_store and r.kind = 'servico' and r.status in ('enviada', 'confirmada', 'em_andamento')
             and r.starts_at < ((now() at time zone public.loja_fuso())::date + 1)::timestamp at time zone public.loja_fuso()
             and coalesce(r.ends_at, r.starts_at) >= (now() at time zone public.loja_fuso())::date::timestamp at time zone public.loja_fuso()),
    'concluidos_30d', (select count(*) from requests r where r.store_id = p_store and r.status = 'concluida' and r.atualizado_em > now() - interval '30 days'),
    'faturamento_30d_cents', case when p_com_valores then
      (select coalesce(sum(r.total_cents), 0) from requests r where r.store_id = p_store and r.status = 'concluida' and r.atualizado_em > now() - interval '30 days') end,
    'produtos_ativos', (select count(*) from products p where p.store_id = p_store and p.active),
    'estoque_baixo', (select count(*) from products p where p.store_id = p_store and p.active and p.venda = 'app' and p.stock <= p.stock_min),
    'servicos_ativos', (select count(*) from services v where v.store_id = p_store and v.active));
$$;

create or replace function public.loja_painel(p_store uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s stores; v_papel text := public.loja_papel(p_store); v_gestao boolean;
begin
  if v_papel is null then raise exception 'Loja não disponível.' using errcode = '42501'; end if;
  v_gestao := v_papel in ('owner', 'manager');
  select * into s from stores where id = p_store;
  return jsonb_build_object(
    'papel', v_papel,
    'loja', jsonb_build_object('id', s.id, 'name', s.name, 'kind', s.kind, 'oferece', s.oferece, 'status', s.status, 'motivo_status', s.motivo_status,
      'is_open', s.is_open, 'address', s.address, 'neighborhood', s.neighborhood, 'city', s.city, 'lat', s.lat, 'lng', s.lng, 'phone', s.phone,
      'photo_url', s.photo_url, 'responsavel', s.responsavel, 'documento', case when v_gestao then s.documento end,
      'response_deadline_min', s.response_deadline_min, 'auto_confirm', s.auto_confirm, 'cancel_until_min', s.cancel_until_min,
      'pickup_enabled', s.pickup_enabled, 'pickup_prepare_min', s.pickup_prepare_min,
      'delivery_enabled', s.delivery_enabled, 'delivery_mode', s.delivery_mode, 'delivery_fee_cents', s.delivery_fee_cents,
      'delivery_radius_km', s.delivery_radius_km, 'delivery_min_order_cents', s.delivery_min_order_cents,
      'delivery_free_over_cents', s.delivery_free_over_cents, 'delivery_eta_min', s.delivery_eta_min, 'delivery_eta_max', s.delivery_eta_max,
      'emergencia_24h', s.emergencia_24h, 'rating_avg', s.rating_avg, 'rating_count', s.rating_count,
      'aberta_agora', public.loja_aberta_agora(s.id)),
    'horarios', coalesce((select jsonb_agg(jsonb_build_object('weekday', h.weekday, 'opens', to_char(h.opens, 'HH24:MI'), 'closes', to_char(h.closes, 'HH24:MI'))
                                           order by h.weekday, h.opens) from store_hours h where h.store_id = s.id), '[]'::jsonb),
    'folgas', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'starts_at', t.starts_at, 'ends_at', t.ends_at, 'reason', t.reason) order by t.starts_at)
                        from time_off t where t.store_id = s.id and t.ends_at > now()), '[]'::jsonb),
    'documentos', case when v_gestao then coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'tipo', d.tipo, 'status', d.status, 'criado_em', d.criado_em) order by d.criado_em)
                        from store_documents d where d.store_id = s.id), '[]'::jsonb) else '[]'::jsonb end,
    'checklist', public.loja_checklist(s.id),
    'numeros', public.loja_numeros(s.id, v_gestao));
end;
$$;

-- Todas as lojas da conta lado a lado (visão consolidada de quem tem mais de uma).
create or replace function public.lojista_resumo()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'kind', s.kind, 'status', s.status, 'role', m.role, 'city', s.city,
      'rating_avg', s.rating_avg, 'rating_count', s.rating_count, 'numeros', public.loja_numeros(s.id, m.role in ('owner', 'manager'))) order by s.criado_em), '[]'::jsonb)
  into v from store_members m join stores s on s.id = m.store_id where m.user_id = auth.uid() and m.active;
  return jsonb_build_object('lojas', v, 'total', jsonb_build_object(
    'aguardando', (select coalesce(sum((x -> 'numeros' ->> 'aguardando')::int), 0) from jsonb_array_elements(v) x),
    'abertos', (select coalesce(sum((x -> 'numeros' ->> 'abertos')::int), 0) from jsonb_array_elements(v) x),
    'hoje', (select coalesce(sum((x -> 'numeros' ->> 'hoje')::int), 0) from jsonb_array_elements(v) x),
    'concluidos_30d', (select coalesce(sum((x -> 'numeros' ->> 'concluidos_30d')::int), 0) from jsonb_array_elements(v) x),
    'faturamento_30d_cents', (select coalesce(sum((x -> 'numeros' ->> 'faturamento_30d_cents')::int), 0) from jsonb_array_elements(v) x)));
end;
$$;

-- Loja que deixa de ser clínica deixa de atender emergência 24 h.
create or replace function public.loja_emergencia_so_clinica()
returns trigger language plpgsql as $$
begin
  if new.kind <> 'clinica' then new.emergencia_24h := false; end if;
  return new;
end;
$$;
drop trigger if exists stores_emergencia_so_clinica on public.stores;
create trigger stores_emergencia_so_clinica before update of kind on public.stores
  for each row execute function public.loja_emergencia_so_clinica();

-- ============================================================
-- Solicitações e agenda
-- ============================================================
-- O pedido visto pela loja: primeiro nome do tutor e o pet, sem telefone nem
-- e-mail (a conversa é pelo chat). O endereço só aparece em entrega e passeio.
create or replace function public.loja_solicitacao_json(r requests)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', r.id, 'numero', r.numero, 'status', r.status, 'kind', r.kind, 'fulfillment', r.fulfillment,
    'subtotal_cents', r.subtotal_cents, 'delivery_fee_cents', r.delivery_fee_cents, 'discount_cents', r.discount_cents, 'total_cents', r.total_cents,
    'pay_method', r.pay_method,
    'pago', exists (select 1 from payments pg where pg.request_id = r.id and pg.status = 'pago'),
    'message', r.message, 'motivo', r.motivo, 'endereco', r.endereco_texto,
    'expira_em', r.expira_em, 'criado_em', r.criado_em, 'atualizado_em', r.atualizado_em, 'starts_at', r.starts_at, 'ends_at', r.ends_at,
    'servico', (select jsonb_build_object('id', v.id, 'name', v.name, 'modelo', v.modelo) from services v where v.id = r.service_id),
    'extras', r.extras,
    'dias', coalesce((select jsonb_agg(d.dia order by d.dia) from request_days d where d.request_id = r.id), '[]'::jsonb),
    'pet', (select jsonb_build_object('nome', p.nome, 'especie', p.especie) from pets p where p.id = r.pet_id),
    'tutor', (select split_part(btrim(pr.nome), ' ', 1) from profiles pr where pr.id = r.user_id),
    'itens', coalesce((select jsonb_agg(jsonb_build_object('nome', ri.nome, 'qty', ri.qty, 'unit_cents', ri.unit_cents) order by ri.id)
                       from request_items ri where ri.request_id = r.id), '[]'::jsonb),
    'eventos', coalesce((select jsonb_agg(jsonb_build_object('status', e.to_status, 'at', e.at, 'reason', e.reason) order by e.at)
                         from request_events e where e.request_id = r.id), '[]'::jsonb));
$$;

-- p_filtro: 'aguardando' (esperam resposta), 'abertas' (em atendimento) ou 'encerradas'.
-- Pedido que ainda espera o Pix do tutor não chegou à loja e não aparece.
create or replace function public.loja_solicitacoes(p_store uuid, p_filtro text default 'aguardando')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_status text[];
begin
  if not public.loja_membro(p_store) then raise exception 'Loja não disponível.' using errcode = '42501'; end if;
  v_status := case p_filtro
    when 'aguardando' then array['enviada']
    when 'abertas' then array['confirmada', 'pronta', 'em_entrega', 'em_andamento']
    when 'encerradas' then array['concluida', 'recusada', 'cancelada', 'expirada', 'nao_compareceu'] end;
  if v_status is null then raise exception 'Filtro inválido.' using errcode = '22023'; end if;
  return coalesce((select jsonb_agg(public.loja_solicitacao_json(r) order by
                      case when p_filtro = 'encerradas' then null else coalesce(r.expira_em, r.starts_at, r.criado_em) end asc nulls last, r.atualizado_em desc)
                   from (select * from requests where store_id = p_store and status = any (v_status)
                         order by atualizado_em desc limit 100) r), '[]'::jsonb);
end;
$$;

-- Reservas de serviço que tocam o período (dias contados no fuso da loja).
create or replace function public.loja_agenda(p_store uuid, p_de date, p_dias int default 7)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_ini timestamptz; v_fim timestamptz;
begin
  if not public.loja_membro(p_store) then raise exception 'Loja não disponível.' using errcode = '42501'; end if;
  if p_de is null or p_dias is null or p_dias < 1 or p_dias > 42 then raise exception 'Período inválido.' using errcode = '22023'; end if;
  v_ini := p_de::timestamp at time zone public.loja_fuso();
  v_fim := (p_de + p_dias)::timestamp at time zone public.loja_fuso();
  return jsonb_build_object('de', p_de, 'dias', p_dias,
    'reservas', coalesce((select jsonb_agg(public.loja_solicitacao_json(r) order by r.starts_at) from requests r
      where r.store_id = p_store and r.kind = 'servico' and r.starts_at is not null
        and r.status in ('enviada', 'confirmada', 'em_andamento', 'concluida', 'nao_compareceu')
        and r.starts_at < v_fim and coalesce(r.ends_at, r.starts_at) >= v_ini), '[]'::jsonb),
    'folgas', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'starts_at', t.starts_at, 'ends_at', t.ends_at, 'reason', t.reason) order by t.starts_at)
                        from time_off t where t.store_id = p_store and t.starts_at < v_fim and t.ends_at > v_ini), '[]'::jsonb));
end;
$$;

-- ============================================================
-- Horários e folgas (dono ou gerente)
-- ============================================================
-- Troca a semana inteira: [{"weekday":1,"opens":"09:00","closes":"18:00"}, ...].
-- O mesmo dia pode ter dois turnos, desde que não se cruzem.
create or replace function public.loja_horarios_salvar(p_store uuid, p_horarios jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_ruins int; v_cruzam boolean;
begin
  if not public.loja_membro(p_store, array['owner', 'manager']) then raise exception 'Só o dono ou o gerente muda os horários.' using errcode = '42501'; end if;
  if p_horarios is null or jsonb_typeof(p_horarios) <> 'array' or jsonb_array_length(p_horarios) > 21 then
    raise exception 'Horários inválidos.' using errcode = '22023';
  end if;
  begin
    with t as (select n, (x ->> 'weekday')::int as wd, (x ->> 'opens')::time as o, (x ->> 'closes')::time as c
               from jsonb_array_elements(p_horarios) with ordinality as e(x, n))
    select (select count(*) from t where wd is null or wd not between 0 and 6 or o is null or c is null or c <= o),
           exists (select 1 from t a join t b on a.n < b.n and a.wd = b.wd and a.o < b.c and b.o < a.c)
    into v_ruins, v_cruzam;
  exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    raise exception 'Horários inválidos.' using errcode = '22023';
  end;
  if v_ruins > 0 then raise exception 'Cada turno precisa fechar depois de abrir.' using errcode = '22023'; end if;
  if v_cruzam then raise exception 'Dois turnos do mesmo dia estão se cruzando.' using errcode = '22023'; end if;
  delete from store_hours where store_id = p_store;
  insert into store_hours (store_id, weekday, opens, closes)
  select p_store, (x ->> 'weekday')::int, (x ->> 'opens')::time, (x ->> 'closes')::time from jsonb_array_elements(p_horarios) x;
  update stores set atualizado_em = now() where id = p_store;
end;
$$;

create or replace function public.loja_folga_salvar(p_store uuid, p_inicio timestamptz, p_fim timestamptz, p_motivo text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not public.loja_membro(p_store, array['owner', 'manager']) then raise exception 'Só o dono ou o gerente marca folgas.' using errcode = '42501'; end if;
  if p_inicio is null or p_fim is null or p_fim <= p_inicio then raise exception 'A folga precisa terminar depois de começar.' using errcode = '22023'; end if;
  if p_fim < now() then raise exception 'Esta folga já passou.' using errcode = '22023'; end if;
  if p_fim - p_inicio > interval '90 days' then raise exception 'A folga pode ter no máximo 90 dias.' using errcode = '22023'; end if;
  if (select count(*) from time_off where store_id = p_store and ends_at > now()) >= 50 then
    raise exception 'Muitas folgas marcadas. Remova as antigas.' using errcode = '23514';
  end if;
  insert into time_off (store_id, starts_at, ends_at, reason) values (p_store, p_inicio, p_fim, nullif(left(btrim(coalesce(p_motivo, '')), 120), ''))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.loja_folga_remover(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare v_store uuid;
begin
  select store_id into v_store from time_off where id = p_id;
  if v_store is null or not public.loja_membro(v_store, array['owner', 'manager']) then raise exception 'Folga não encontrada.' using errcode = '42501'; end if;
  delete from time_off where id = p_id;
end;
$$;

-- ============================================================
-- Catálogo: produtos
-- ============================================================
create or replace function public.loja_produto_gestao_json(p products)
returns jsonb language sql stable as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'categoria', p.categoria, 'description', p.description, 'price_cents', p.price_cents,
    'photo_url', p.photo_url, 'barcode', p.barcode, 'venda', p.venda, 'receita_msg', p.receita_msg, 'mostrar_preco', p.mostrar_preco,
    'mostrar_estoque', p.mostrar_estoque, 'mensagem_tutor', p.mensagem_tutor, 'stock', p.stock, 'stock_min', p.stock_min,
    'hide_when_zero', p.hide_when_zero, 'active', p.active, 'bloqueado_admin', p.bloqueado_admin, 'atualizado_em', p.atualizado_em);
$$;

create or replace function public.loja_produtos(p_store uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.loja_membro(p_store) then raise exception 'Loja não disponível.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(public.loja_produto_gestao_json(p) order by p.active desc, p.name) from products p where p.store_id = p_store), '[]'::jsonb);
end;
$$;

-- Cria (p_id nulo) ou muda um produto. Só os campos enviados mudam.
create or replace function public.loja_produto_salvar(p_store uuid, p_id uuid, p_campos jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_permitidos text[] := array['name', 'categoria', 'description', 'price_cents', 'barcode', 'venda', 'receita_msg', 'mostrar_preco',
  'mostrar_estoque', 'mensagem_tutor', 'stock', 'stock_min', 'hide_when_zero', 'active'];
  k text; v_id uuid := p_id; c jsonb := coalesce(p_campos, '{}'::jsonb);
begin
  if not public.loja_membro(p_store, array['owner', 'manager']) then raise exception 'Só o dono ou o gerente muda o catálogo.' using errcode = '42501'; end if;
  if (select oferece from stores where id = p_store) = 'servicos' then
    raise exception 'Esta loja está cadastrada só com serviços. Mude em Configurações para vender produtos.' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(c) loop
    if not k = any (v_permitidos) then raise exception 'Campo não editável: %', k using errcode = '22023'; end if;
  end loop;
  begin
    if v_id is null then
      if char_length(btrim(coalesce(c ->> 'name', ''))) < 2 then raise exception 'Informe o nome do produto.' using errcode = '22023'; end if;
      if c ->> 'price_cents' is null then raise exception 'Informe o preço.' using errcode = '22023'; end if;
      if (select count(*) from products where store_id = p_store) >= 2000 then raise exception 'Limite de produtos atingido.' using errcode = '22023'; end if;
      insert into products (store_id, name, price_cents) values (p_store, btrim(c ->> 'name'), (c ->> 'price_cents')::int) returning id into v_id;
    elsif not exists (select 1 from products where id = v_id and store_id = p_store) then
      raise exception 'Produto não encontrado.' using errcode = '22023';
    end if;
    update products p set
      name = coalesce(nullif(btrim(c ->> 'name'), ''), p.name),
      categoria = coalesce(c ->> 'categoria', p.categoria),
      description = case when c ? 'description' then nullif(btrim(c ->> 'description'), '') else p.description end,
      price_cents = coalesce((c ->> 'price_cents')::int, p.price_cents),
      barcode = case when c ? 'barcode' then nullif(btrim(c ->> 'barcode'), '') else p.barcode end,
      venda = coalesce(c ->> 'venda', p.venda),
      receita_msg = case when c ? 'receita_msg' then nullif(btrim(c ->> 'receita_msg'), '') else p.receita_msg end,
      mostrar_preco = coalesce((c ->> 'mostrar_preco')::boolean, p.mostrar_preco),
      mostrar_estoque = coalesce((c ->> 'mostrar_estoque')::boolean, p.mostrar_estoque),
      mensagem_tutor = case when c ? 'mensagem_tutor' then nullif(btrim(c ->> 'mensagem_tutor'), '') else p.mensagem_tutor end,
      stock = coalesce((c ->> 'stock')::int, p.stock),
      stock_min = coalesce((c ->> 'stock_min')::int, p.stock_min),
      hide_when_zero = coalesce((c ->> 'hide_when_zero')::boolean, p.hide_when_zero),
      active = coalesce((c ->> 'active')::boolean, p.active),
      atualizado_em = now()
    where p.id = v_id;
  exception
    when check_violation or invalid_text_representation or numeric_value_out_of_range or string_data_right_truncation then
      raise exception 'Confira os dados do produto: nome, preço e estoque.' using errcode = '22023';
  end;
  return v_id;
end;
$$;

-- A equipe toda acerta o estoque (contagem do dia), sem mexer em preço.
create or replace function public.loja_produto_estoque(p_id uuid, p_estoque int)
returns void language plpgsql security definer set search_path = public as $$
declare v_store uuid;
begin
  select store_id into v_store from products where id = p_id;
  if v_store is null or not public.loja_membro(v_store) then raise exception 'Produto não encontrado.' using errcode = '42501'; end if;
  if p_estoque is null or p_estoque < 0 or p_estoque > 1000000 then raise exception 'Estoque inválido.' using errcode = '22023'; end if;
  update products set stock = p_estoque, atualizado_em = now() where id = p_id;
end;
$$;

-- ============================================================
-- Catálogo: serviços (por horário, passeio, creche por dia e hotel por diárias)
-- ============================================================
create or replace function public.loja_servico_gestao_json(sv services)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', sv.id, 'name', sv.name, 'description', sv.description, 'modelo', sv.modelo, 'duration_min', sv.duration_min,
    'capacity', sv.capacity, 'buffer_min', sv.buffer_min, 'price_cents', sv.price_cents, 'active', sv.active,
    'requires_vaccines', sv.requires_vaccines, 'tipo_clinico', sv.tipo_clinico,
    'entrada_ate', to_char(sv.entrada_ate, 'HH24:MI'), 'retirada_desde', to_char(sv.retirada_desde, 'HH24:MI'),
    'tarifas', coalesce((select jsonb_object_agg(size, night_cents) from lodging_rates where service_id = sv.id), '{}'::jsonb),
    'extras', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'price_cents', price_cents, 'por_dia', por_dia, 'active', active) order by nome)
                        from service_extras where service_id = sv.id), '[]'::jsonb),
    'planos', coalesce((select jsonb_agg(jsonb_build_object('period', period, 'price_cents', price_cents, 'package_days', package_days, 'package_cents', package_cents)
                                         order by period, package_days nulls first) from daycare_plans where service_id = sv.id), '[]'::jsonb),
    'passeio', (select jsonb_build_object('price_30_cents', w.price_30_cents, 'price_60_cents', w.price_60_cents, 'radius_km', w.radius_km, 'max_pets', w.max_pets,
                  'weekdays', to_jsonb(w.weekdays), 'window_start', to_char(w.window_start, 'HH24:MI'), 'window_end', to_char(w.window_end, 'HH24:MI'))
                from walk_rules w where w.service_id = sv.id));
$$;

create or replace function public.loja_servicos(p_store uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.loja_membro(p_store) then raise exception 'Loja não disponível.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(public.loja_servico_gestao_json(v) order by v.active desc, v.name) from services v where v.store_id = p_store), '[]'::jsonb);
end;
$$;

-- Cria (p_id nulo) ou muda um serviço. O modelo é escolhido na criação e não muda.
-- p_campos: name, description, modelo, duration_min, capacity, buffer_min, price_cents, active,
--   requires_vaccines, tipo_clinico, entrada_ate, retirada_desde e as regras do modelo:
--   "tarifas": {"pequeno":8000,"medio":9000,"grande":11000}            (diarias)
--   "extras":  [{"nome":"Banho na saída","price_cents":5000,"por_dia":false}]  (diarias)
--   "planos":  [{"period":"dia","price_cents":7000},{"period":"dia","price_cents":30000,"package_days":5,"package_cents":30000}]  (dia)
--   "passeio": {"price_30_cents":3000,"price_60_cents":5000,"radius_km":3,"max_pets":3,"weekdays":[1,2,3,4,5],"window_start":"07:00","window_end":"19:00"}
create or replace function public.loja_servico_salvar(p_store uuid, p_id uuid, p_campos jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_permitidos text[] := array['name', 'description', 'modelo', 'duration_min', 'capacity', 'buffer_min', 'price_cents', 'active',
  'requires_vaccines', 'tipo_clinico', 'entrada_ate', 'retirada_desde', 'tarifas', 'extras', 'planos', 'passeio'];
  k text; v_id uuid := p_id; c jsonb := coalesce(p_campos, '{}'::jsonb); sv services; s stores; w jsonb;
begin
  if not public.loja_membro(p_store, array['owner', 'manager']) then raise exception 'Só o dono ou o gerente muda os serviços.' using errcode = '42501'; end if;
  select * into s from stores where id = p_store;
  if s.oferece = 'produtos' then
    raise exception 'Esta loja está cadastrada só com produtos. Mude em Configurações para oferecer serviços.' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(c) loop
    if not k = any (v_permitidos) then raise exception 'Campo não editável: %', k using errcode = '22023'; end if;
  end loop;
  begin
    if v_id is null then
      if char_length(btrim(coalesce(c ->> 'name', ''))) < 2 then raise exception 'Informe o nome do serviço.' using errcode = '22023'; end if;
      if (select count(*) from services where store_id = p_store) >= 200 then raise exception 'Limite de serviços atingido.' using errcode = '22023'; end if;
      insert into services (store_id, name, modelo) values (p_store, btrim(c ->> 'name'), coalesce(c ->> 'modelo', 'horario')) returning id into v_id;
    else
      select * into sv from services where id = v_id and store_id = p_store;
      if sv.id is null then raise exception 'Serviço não encontrado.' using errcode = '22023'; end if;
      if c ? 'modelo' and c ->> 'modelo' <> sv.modelo then raise exception 'O tipo do serviço não muda. Crie outro serviço.' using errcode = '22023'; end if;
    end if;
    update services v set
      name = coalesce(nullif(btrim(c ->> 'name'), ''), v.name),
      description = case when c ? 'description' then nullif(btrim(c ->> 'description'), '') else v.description end,
      duration_min = case when c ? 'duration_min' then (c ->> 'duration_min')::int else v.duration_min end,
      capacity = coalesce((c ->> 'capacity')::int, v.capacity),
      buffer_min = coalesce((c ->> 'buffer_min')::int, v.buffer_min),
      price_cents = case when c ? 'price_cents' then (c ->> 'price_cents')::int else v.price_cents end,
      requires_vaccines = coalesce((c ->> 'requires_vaccines')::boolean, v.requires_vaccines),
      tipo_clinico = case when c ? 'tipo_clinico' then nullif(c ->> 'tipo_clinico', '') else v.tipo_clinico end,
      entrada_ate = case when c ? 'entrada_ate' then nullif(c ->> 'entrada_ate', '')::time else v.entrada_ate end,
      retirada_desde = case when c ? 'retirada_desde' then nullif(c ->> 'retirada_desde', '')::time else v.retirada_desde end,
      active = coalesce((c ->> 'active')::boolean, v.active)
    where v.id = v_id
    returning * into sv;

    if sv.tipo_clinico is not null and s.kind <> 'clinica' then raise exception 'Só clínicas marcam consulta, vacina ou retorno.' using errcode = '22023'; end if;

    if c ? 'tarifas' then
      if sv.modelo <> 'diarias' then raise exception 'Tarifa por porte é só para hospedagem.' using errcode = '22023'; end if;
      delete from lodging_rates where service_id = v_id;
      insert into lodging_rates (service_id, size, night_cents) select v_id, key, value::text::int from jsonb_each(c -> 'tarifas');
    end if;
    if c ? 'extras' then
      if sv.modelo <> 'diarias' then raise exception 'Extras são só para hospedagem.' using errcode = '22023'; end if;
      if jsonb_array_length(c -> 'extras') > 20 then raise exception 'No máximo 20 extras.' using errcode = '22023'; end if;
      -- A reserva guarda o nome e o preço do extra, então trocar a lista não mexe no histórico.
      delete from service_extras where service_id = v_id;
      insert into service_extras (service_id, nome, price_cents, por_dia)
      select v_id, btrim(x ->> 'nome'), (x ->> 'price_cents')::int, coalesce((x ->> 'por_dia')::boolean, false) from jsonb_array_elements(c -> 'extras') x;
    end if;
    if c ? 'planos' then
      if sv.modelo <> 'dia' then raise exception 'Planos por período são só para creche.' using errcode = '22023'; end if;
      if jsonb_array_length(c -> 'planos') > 12 then raise exception 'No máximo 12 planos.' using errcode = '22023'; end if;
      delete from daycare_plans where service_id = v_id;
      insert into daycare_plans (service_id, period, price_cents, package_days, package_cents)
      select v_id, x ->> 'period', (x ->> 'price_cents')::int, (x ->> 'package_days')::int, (x ->> 'package_cents')::int from jsonb_array_elements(c -> 'planos') x;
    end if;
    if c ? 'passeio' then
      if sv.modelo <> 'passeio' then raise exception 'Regras de passeio são só para passeador.' using errcode = '22023'; end if;
      w := c -> 'passeio';
      insert into walk_rules (service_id, price_30_cents, price_60_cents, radius_km, max_pets, weekdays, window_start, window_end)
      values (v_id, (w ->> 'price_30_cents')::int, (w ->> 'price_60_cents')::int, coalesce((w ->> 'radius_km')::numeric, 3), coalesce((w ->> 'max_pets')::int, 3),
        coalesce((select array_agg(distinct d::int order by d::int) from jsonb_array_elements_text(w -> 'weekdays') d), array[1, 2, 3, 4, 5]),
        coalesce((w ->> 'window_start')::time, '07:00'), coalesce((w ->> 'window_end')::time, '19:00'))
      on conflict (service_id) do update set price_30_cents = excluded.price_30_cents, price_60_cents = excluded.price_60_cents,
        radius_km = excluded.radius_km, max_pets = excluded.max_pets, weekdays = excluded.weekdays,
        window_start = excluded.window_start, window_end = excluded.window_end;
      if exists (select 1 from walk_rules r where r.service_id = v_id and (cardinality(r.weekdays) = 0 or not r.weekdays <@ array[0, 1, 2, 3, 4, 5, 6])) then
        raise exception 'Escolha os dias de passeio.' using errcode = '22023';
      end if;
    end if;
  exception
    when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range or invalid_datetime_format
      or datetime_field_overflow or string_data_right_truncation or unique_violation then
      raise exception 'Confira os dados do serviço: preços, horários e vagas.' using errcode = '22023';
  end;

  -- Serviço ativo precisa do que o tutor usa para reservar.
  if sv.active then
    if sv.modelo = 'horario' and (sv.duration_min is null or sv.price_cents is null) then
      raise exception 'Informe a duração e o preço do serviço.' using errcode = '22023';
    elsif sv.modelo = 'passeio' and not exists (select 1 from walk_rules where service_id = v_id) then
      raise exception 'Informe os preços e os dias de passeio.' using errcode = '22023';
    elsif sv.modelo = 'dia' and not exists (select 1 from daycare_plans where service_id = v_id and package_days is null) then
      raise exception 'Informe o preço do dia ou do meio período.' using errcode = '22023';
    elsif sv.modelo = 'diarias' and (select count(*) from lodging_rates where service_id = v_id) < 3 then
      raise exception 'Informe a diária dos três portes.' using errcode = '22023';
    end if;
  end if;
  return v_id;
end;
$$;

-- ============================================================
-- Permissões
-- ============================================================
revoke all on function public.lojista_limite_lojas(text), public.loja_numeros(uuid, boolean), public.loja_solicitacao_json(requests),
  public.loja_produto_gestao_json(products), public.loja_servico_gestao_json(services) from public, anon, authenticated;
revoke all on function public.lojista_conta(), public.lojista_modelo_salvar(text, text[]), public.loja_criar(text, text, text, text, text),
  public.loja_papel(uuid), public.loja_painel(uuid), public.lojista_resumo(), public.loja_solicitacoes(uuid, text), public.loja_agenda(uuid, date, int),
  public.loja_horarios_salvar(uuid, jsonb), public.loja_folga_salvar(uuid, timestamptz, timestamptz, text), public.loja_folga_remover(bigint),
  public.loja_produtos(uuid), public.loja_produto_salvar(uuid, uuid, jsonb), public.loja_produto_estoque(uuid, int),
  public.loja_servicos(uuid), public.loja_servico_salvar(uuid, uuid, jsonb) from public, anon;
grant execute on function public.lojista_conta(), public.lojista_modelo_salvar(text, text[]), public.loja_criar(text, text, text, text, text),
  public.loja_papel(uuid), public.loja_painel(uuid), public.lojista_resumo(), public.loja_solicitacoes(uuid, text), public.loja_agenda(uuid, date, int),
  public.loja_horarios_salvar(uuid, jsonb), public.loja_folga_salvar(uuid, timestamptz, timestamptz, text), public.loja_folga_remover(bigint),
  public.loja_produtos(uuid), public.loja_produto_salvar(uuid, uuid, jsonb), public.loja_produto_estoque(uuid, int),
  public.loja_servicos(uuid), public.loja_servico_salvar(uuid, uuid, jsonb) to authenticated;
