-- Guarda compartilhada (BUSINESS.md 5.45): o que cada pessoa pode fazer e
-- quem é responsável por cada cuidado.
--
-- Permissões, por pessoa e por pet:
--   ver          vê tudo do pet e não registra nada;
--   registrar    registra e marca como feito, e só muda o que ela mesma registrou;
--   administrar  também muda a ficha do pet e o que os outros registraram.
-- O titular pode tudo, e só ele convida, remove e muda a permissão.
--
-- A leitura continua em is_pet_owner() e nas políticas de cada tabela. A
-- escrita passa por um gatilho único, como o limite do plano.

-- ============================================================
-- Permissão em quem divide a guarda e no convite
-- ============================================================
-- Quem já divide a guarda hoje faz tudo o que 'administrar' faz: ninguém perde
-- acesso. Versões antigas do app convidam sem informar a permissão e caem no
-- mesmo caso, que é o que a tela delas promete.
alter table public.pet_members add column if not exists permissao text not null default 'administrar';
alter table public.pet_members drop constraint if exists pet_members_permissao_check;
alter table public.pet_members add constraint pet_members_permissao_check
  check (permissao in ('ver', 'registrar', 'administrar'));
alter table public.pet_invites add column if not exists permissao text not null default 'administrar';
alter table public.pet_invites drop constraint if exists pet_invites_permissao_check;
alter table public.pet_invites add constraint pet_invites_permissao_check
  check (permissao in ('ver', 'registrar', 'administrar'));

-- 'titular', a permissão de quem divide a guarda, ou null para os demais.
create or replace function public.guarda_permissao(p_pet uuid, p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when p.tutor_id = p_user then 'titular' else m.permissao end
  from public.pets p
  left join public.pet_members m on m.pet_id = p.id and m.user_id = p_user
  where p.id = p_pet
$$;
revoke all on function public.guarda_permissao(uuid, uuid) from public, anon, authenticated;

-- ============================================================
-- Escrita conforme a permissão
-- ============================================================
/**
 * Roda antes dos outros gatilhos (nome em ordem alfabética). Deixa passar:
 * o servidor (sem auth.uid()), o efeito de outros gatilhos e das exclusões em
 * cascata (profundidade > 1), o titular e quem administra. Quem não divide a
 * guarda fica com as políticas da tabela, como sempre.
 */
create or replace function public.guarda_conferir_permissao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_eu uuid := auth.uid();
  v_antigo jsonb;
  v_novo jsonb;
  v_pet uuid;
  v_permissao text;
  v_registrar boolean := false;
  v_autor text;
  v_mudou text[];
  v_livres text[];
begin
  if v_eu is null or pg_trigger_depth() > 1 then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op <> 'INSERT' then v_antigo := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_novo := to_jsonb(new); end if;

  -- Confere o pet de antes e o de depois: não dá para mover um registro para fora da regra.
  for v_pet in
    select distinct case
        when tg_table_name = 'pets' then (d.linha->>'id')::uuid
        when tg_table_name = 'medication_doses' then (select r.pet_id from public.medications r where r.id = (d.linha->>'medication_id')::uuid)
        else (d.linha->>'pet_id')::uuid
      end
    from (values (v_antigo), (v_novo)) d (linha)
    where d.linha is not null
  loop
    continue when v_pet is null;
    v_permissao := public.guarda_permissao(v_pet, v_eu);
    if v_permissao = 'ver' then
      -- O app cria as doses previstas do dia ao abrir a tela: para quem só vê, não faz nada.
      if tg_table_name = 'medication_doses' and tg_op = 'INSERT' and (v_novo->>'confirmada_em') is null then
        return null;
      end if;
      raise exception 'Sua permissão neste pet é só para ver. Peça ao titular para poder registrar.'
        using errcode = '42501', hint = 'guarda_so_ver';
    end if;
    if v_permissao = 'registrar' then v_registrar := true; end if;
  end loop;

  if not v_registrar or tg_op = 'INSERT' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  -- Quem registra muda e apaga o que é seu.
  v_autor := coalesce(v_antigo->>'criado_por', v_antigo->>'feito_por', v_antigo->>'tutor_id');
  if tg_table_name <> 'pets' and v_autor = v_eu::text then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if tg_op = 'UPDATE' then
    -- O dia do diário, a dose e a refeição servida são de todos que cuidam.
    if tg_table_name in ('medication_doses', 'diario_saude', 'refeicoes_servidas') then return new; end if;
    -- Dos outros, só o que faz parte de registrar: concluir, baixar o estoque e pesar.
    v_livres := case tg_table_name
      when 'reminders' then array['proxima_em', 'ativo', 'ultimo_aviso_em']
      when 'medications' then array['estoque_atual', 'estoque_avisado_em']
      when 'alimentos_pet' then array['estoque_g']
      when 'pets' then array['peso_atual']
      else array[]::text[]
    end;
    -- Assumir um cuidado ou devolver o que estava com a própria pessoa.
    if tg_table_name = 'reminders' and v_eu::text in (v_novo->>'responsavel_id', v_antigo->>'responsavel_id') then
      v_livres := v_livres || 'responsavel_id'::text;
    end if;
    select coalesce(array_agg(n.key), '{}') into v_mudou
    from jsonb_each(v_novo) n
    where n.value is distinct from v_antigo->n.key and n.key not in ('atualizado_em', 'atualizado_por');
    if v_mudou <@ v_livres then return new; end if;
  end if;

  raise exception '%', case when tg_table_name = 'pets'
      then 'Só o titular ou quem administra o pet pode mudar a ficha.'
      else 'Só quem registrou, o titular ou quem administra o pet pode mudar isso.' end
    using errcode = '42501', hint = 'guarda_so_registrar';
end;
$$;
revoke all on function public.guarda_conferir_permissao() from public, anon, authenticated;

-- Despesas, passeios, viagens e reservas ficam de fora: são de quem criou, e
-- não do histórico de saúde do pet.
do $$
declare
  t text;
begin
  foreach t in array array['vaccinations', 'dewormings', 'weights', 'visits', 'medications', 'medication_doses', 'reminders',
    'documentos_saude', 'marcos', 'diario_saude', 'condicoes_saude', 'condicao_registros', 'marcacoes_corpo',
    'marcacao_registros', 'alimentos_pet', 'refeicoes_plano', 'refeicoes_servidas', 'restricoes_alimentares',
    'cuidados_feitos', 'transicoes_alimentares', 'suplemento_observacoes', 'alergias_pet'] loop
    execute format('drop trigger if exists aa_guarda_permissao on public.%I', t);
    execute format('create trigger aa_guarda_permissao before insert or update or delete on public.%I for each row execute function public.guarda_conferir_permissao()', t);
  end loop;
end $$;
drop trigger if exists aa_guarda_permissao on public.pets;
create trigger aa_guarda_permissao before update on public.pets
  for each row execute function public.guarda_conferir_permissao();
-- Publicar na comunidade é falar em nome do pet.
drop trigger if exists aa_guarda_permissao on public.posts;
create trigger aa_guarda_permissao before insert on public.posts
  for each row execute function public.guarda_conferir_permissao();

-- ============================================================
-- Convidar, aceitar e ver com a permissão
-- ============================================================
-- A assinatura antiga sai para não haver duas funções com o mesmo nome; o
-- terceiro argumento é opcional, então o app antigo continua convidando.
drop function if exists public.guarda_convidar(uuid[], text);
create or replace function public.guarda_convidar(p_pet_ids uuid[], p_email text, p_permissao text default 'administrar')
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, auth
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_pets uuid[];
  v_pet record;
  v_convidado uuid;
  v_token text;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para convidar.' using errcode = '42501'; end if;
  if (select plano from public.profiles where id = auth.uid()) is distinct from 'premium' then
    raise exception 'A guarda compartilhada faz parte do Premium.' using errcode = '42501';
  end if;
  if position('@' in v_email) < 2 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Digite um e-mail válido.' using errcode = '22023';
  end if;
  if v_email = public.guarda_meu_email() then
    raise exception 'Esse e-mail é o da sua conta.' using errcode = '22023';
  end if;

  if p_permissao is null or p_permissao not in ('ver', 'registrar', 'administrar') then
    raise exception 'Escolha o que a pessoa pode fazer.' using errcode = '22023';
  end if;

  select array_agg(distinct x) into v_pets from unnest(coalesce(p_pet_ids, '{}')) x;
  if v_pets is null or cardinality(v_pets) = 0 then
    raise exception 'Escolha pelo menos um pet.' using errcode = '22023';
  end if;
  if (select count(*) from public.pets p where p.id = any(v_pets) and p.tutor_id = auth.uid()) <> cardinality(v_pets) then
    raise exception 'Só o titular pode dividir a guarda destes pets.' using errcode = '42501';
  end if;

  select u.id into v_convidado from auth.users u
  left join public.profiles pr on pr.id = u.id
  where lower(coalesce(pr.email, u.email)) = v_email limit 1;

  if exists (select 1 from public.pet_invites c
             where c.titular_id = auth.uid() and c.email = v_email and public.guarda_convite_aberto(c)
               and c.pet_ids && v_pets) then
    raise exception 'Já existe um convite em aberto para esse e-mail.' using errcode = '23505';
  end if;
  if v_convidado is not null and (select count(*) from public.pet_members m
      where m.user_id = v_convidado and m.pet_id = any(v_pets)) = cardinality(v_pets) then
    raise exception 'Essa pessoa já divide a guarda desses pets.' using errcode = '23505';
  end if;

  for v_pet in select p.id, p.nome from public.pets p where p.id = any(v_pets) loop
    if public.guarda_ocupacao(v_pet.id) >= public.guarda_limite_por_pet() then
      raise exception '% já tem % pessoas na guarda.', v_pet.nome, public.guarda_limite_por_pet() using errcode = '23514';
    end if;
  end loop;

  v_token := encode(gen_random_bytes(24), 'hex');
  insert into public.pet_invites (titular_id, email, pet_ids, token_hash, convidado_id, permissao)
  values (auth.uid(), v_email, v_pets, encode(digest(v_token, 'sha256'), 'hex'), v_convidado, p_permissao)
  returning id into v_id;

  if v_convidado is not null then
    insert into public.notification_log (user_id, type, title, body, deep_link)
    values (v_convidado, 'guarda', 'Convite de guarda compartilhada',
            public.guarda_nome(auth.uid()) || ' quer dividir os cuidados de ' || public.guarda_nomes_pets(v_pets) || ' com você.',
            '/guarda/convite/' || v_id);
  end if;

  return jsonb_build_object('id', v_id, 'token', v_token, 'tem_conta', v_convidado is not null,
                            'expira_em', (select expira_em from public.pet_invites where id = v_id));
end;
$$;
revoke all on function public.guarda_convidar(uuid[], text, text) from public, anon;
grant execute on function public.guarda_convidar(uuid[], text, text) to authenticated;

create or replace function public.guarda_convite(p_id uuid default null, p_token text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c public.pet_invites;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para ver o convite.' using errcode = '42501'; end if;
  c := public.guarda_achar_convite(p_id, p_token);
  if c.id is null then return jsonb_build_object('encontrado', false); end if;
  return jsonb_build_object(
    'encontrado', true,
    'id', c.id,
    'situacao', case when c.status = 'enviado' and c.expira_em <= now() then 'expirado' else c.status end,
    'titular', public.guarda_nome(c.titular_id),
    'proprio', c.titular_id = auth.uid(),
    'pets', public.guarda_pets_json(c.pet_ids),
    'permissao', c.permissao,
    'expira_em', c.expira_em
  );
end;
$$;

create or replace function public.guarda_responder(p_id uuid, p_aceitar boolean, p_pet_ids uuid[] default null, p_token text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.pet_invites;
  v_aceitos uuid[];
  v_pet record;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para responder.' using errcode = '42501'; end if;
  c := public.guarda_achar_convite(p_id, p_token);
  if c.id is null then raise exception 'Convite não encontrado.' using errcode = 'P0002'; end if;
  if c.titular_id = auth.uid() then raise exception 'Este convite é seu.' using errcode = '22023'; end if;
  if not public.guarda_convite_aberto(c) then
    raise exception 'Este convite não está mais aberto.' using errcode = '22023';
  end if;

  if not p_aceitar then
    update public.pet_invites set status = 'recusado', convidado_id = auth.uid(), respondido_em = now() where id = c.id;
    insert into public.notification_log (user_id, type, title, body, deep_link)
    values (c.titular_id, 'guarda', 'Convite recusado',
            public.guarda_nome(auth.uid()) || ' recusou dividir os cuidados de ' || public.guarda_nomes_pets(c.pet_ids) || '.', '/guarda');
    return jsonb_build_object('situacao', 'recusado', 'pets', '[]'::jsonb);
  end if;

  if (select plano from public.profiles where id = c.titular_id) is distinct from 'premium' then
    raise exception 'O Premium de quem convidou não está ativo agora.' using errcode = '42501';
  end if;

  select array_agg(x) into v_aceitos from unnest(c.pet_ids) x
  where p_pet_ids is null or x = any(p_pet_ids);
  -- Só pets que ainda são do titular.
  select array_agg(p.id) into v_aceitos from public.pets p where p.id = any(v_aceitos) and p.tutor_id = c.titular_id;
  if v_aceitos is null then raise exception 'Escolha pelo menos um pet.' using errcode = '22023'; end if;

  for v_pet in select p.id, p.nome from public.pets p where p.id = any(v_aceitos) loop
    if public.guarda_ocupacao(v_pet.id, c.id) >= public.guarda_limite_por_pet()
       and not exists (select 1 from public.pet_members m where m.pet_id = v_pet.id and m.user_id = auth.uid()) then
      raise exception '% já tem % pessoas na guarda.', v_pet.nome, public.guarda_limite_por_pet() using errcode = '23514';
    end if;
  end loop;

  insert into public.pet_members (pet_id, user_id, role, criado_por, aceito_em, permissao)
  select x, auth.uid(), 'guardian', c.titular_id, now(), c.permissao from unnest(v_aceitos) x
  on conflict (pet_id, user_id) do nothing;

  update public.pet_invites set status = 'aceito', convidado_id = auth.uid(), respondido_em = now() where id = c.id;
  insert into public.notification_log (user_id, type, title, body, deep_link)
  values (c.titular_id, 'guarda', 'Convite aceito',
          public.guarda_nome(auth.uid()) || ' agora divide os cuidados de ' || public.guarda_nomes_pets(v_aceitos) || ' com você.', '/guarda');
  return jsonb_build_object('situacao', 'aceito', 'pets', public.guarda_pets_json(v_aceitos));
end;
$$;

create or replace function public.guarda_painel()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'premium', (select plano from public.profiles where id = auth.uid()) = 'premium',
    'limite', public.guarda_limite_por_pet(),
    'pessoas', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'nome', public.guarda_nome(x.user_id),
                                          'desde', x.desde, 'pets', public.guarda_pets_json(x.pets), 'permissoes', x.permissoes) order by x.desde)
      from (select m.user_id, min(m.aceito_em) desde, array_agg(m.pet_id) pets, jsonb_object_agg(m.pet_id, m.permissao) permissoes
            from public.pet_members m join public.pets p on p.id = m.pet_id
            where p.tutor_id = auth.uid() group by m.user_id) x), '[]'::jsonb),
    'convites', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'email', c.email, 'pets', public.guarda_pets_json(c.pet_ids),
                                          'permissao', c.permissao, 'expira_em', c.expira_em) order by c.criado_em desc)
      from public.pet_invites c where c.titular_id = auth.uid() and public.guarda_convite_aberto(c)), '[]'::jsonb),
    'comigo', coalesce((
      select jsonb_agg(jsonb_build_object('titular_id', x.tutor_id, 'titular', public.guarda_nome(x.tutor_id),
                                          'suspensa', x.plano is distinct from 'premium', 'pets', public.guarda_pets_json(x.pets),
                                          'permissoes', x.permissoes))
      from (select p.tutor_id, pr.plano, array_agg(p.id) pets, jsonb_object_agg(p.id, m.permissao) permissoes
            from public.pet_members m join public.pets p on p.id = m.pet_id
            join public.profiles pr on pr.id = p.tutor_id
            where m.user_id = auth.uid() group by p.tutor_id, pr.plano) x), '[]'::jsonb),
    'recebidos', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'titular', public.guarda_nome(c.titular_id),
                                          'pets', public.guarda_pets_json(c.pet_ids), 'permissao', c.permissao, 'expira_em', c.expira_em))
      from public.pet_invites c
      where (c.convidado_id = auth.uid() or c.email = public.guarda_meu_email()) and public.guarda_convite_aberto(c)), '[]'::jsonb)
  );
end;
$$;

create or replace function public.guarda_cuidadores(p_pet_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_pet_owner(p_pet_id) then raise exception 'Sem acesso a este pet.' using errcode = '42501'; end if;
  return (
    select jsonb_build_object('titular', jsonb_build_object('user_id', p.tutor_id, 'nome', public.guarda_nome(p.tutor_id), 'voce', p.tutor_id = auth.uid()),
      'pessoas', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'nome', public.guarda_nome(m.user_id),
                                                              'voce', m.user_id = auth.uid(), 'desde', m.aceito_em, 'permissao', m.permissao) order by m.aceito_em)
                          from public.pet_members m where m.pet_id = p.id), '[]'::jsonb))
    from public.pets p where p.id = p_pet_id
  );
end;
$$;

-- Titular muda o que a pessoa pode fazer em um pet, em alguns ou em todos.
create or replace function public.guarda_mudar_permissao(p_user_id uuid, p_permissao text, p_pet_ids uuid[] default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pets uuid[];
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  if p_permissao is null or p_permissao not in ('ver', 'registrar', 'administrar') then
    raise exception 'Escolha o que a pessoa pode fazer.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.pet_members m join public.pets p on p.id = m.pet_id
                 where p.tutor_id = auth.uid() and m.user_id = p_user_id and (p_pet_ids is null or m.pet_id = any(p_pet_ids))) then
    raise exception 'Essa pessoa não divide a guarda dos seus pets.' using errcode = 'P0002';
  end if;
  with mudou as (
    update public.pet_members m set permissao = p_permissao
    from public.pets p
    where p.id = m.pet_id and p.tutor_id = auth.uid() and m.user_id = p_user_id
      and (p_pet_ids is null or m.pet_id = any(p_pet_ids)) and m.permissao <> p_permissao
    returning m.pet_id
  )
  select array_agg(pet_id) into v_pets from mudou;
  if v_pets is null then return; end if;
  insert into public.notification_log (user_id, type, title, body, deep_link)
  values (p_user_id, 'guarda', 'Sua permissão mudou',
          case p_permissao
            when 'ver' then 'Agora você vê os dados de ' || public.guarda_nomes_pets(v_pets) || ', sem registrar.'
            when 'registrar' then 'Agora você registra os cuidados de ' || public.guarda_nomes_pets(v_pets) || ' e muda o que você registrou.'
            else 'Agora você administra os cuidados de ' || public.guarda_nomes_pets(v_pets) || '.'
          end, '/guarda');
end;
$$;
revoke all on function public.guarda_mudar_permissao(uuid, text, uuid[]) from public, anon;
grant execute on function public.guarda_mudar_permissao(uuid, text, uuid[]) to authenticated;

-- ============================================================
-- Responsável por cada cuidado
-- ============================================================
alter table public.reminders add column if not exists responsavel_id uuid references public.profiles (id) on delete set null;
create index if not exists reminders_responsavel on public.reminders (responsavel_id) where responsavel_id is not null;
comment on column public.reminders.responsavel_id is
  'Quem faz este cuidado e recebe o aviso. Null: o aviso vai para quem criou o lembrete.';

create or replace function public.reminders_conferir_responsavel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.responsavel_id is null then return new; end if;
  if new.pet_id is null then
    raise exception 'Escolha o pet para deixar o cuidado com alguém.' using errcode = '22023';
  end if;
  if coalesce(public.guarda_permissao(new.pet_id, new.responsavel_id), 'ver') = 'ver' then
    raise exception 'Essa pessoa não registra cuidados deste pet.' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function public.reminders_conferir_responsavel() from public, anon, authenticated;
drop trigger if exists reminders_conferir_responsavel on public.reminders;
create trigger reminders_conferir_responsavel before insert or update of responsavel_id, pet_id on public.reminders
  for each row execute function public.reminders_conferir_responsavel();

-- Saiu da guarda ou passou a só ver: os cuidados ficam sem responsável e o
-- aviso volta para quem criou.
create or replace function public.guarda_soltar_cuidados()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    if new.permissao <> 'ver' then return null; end if;
  end if;
  update public.reminders set responsavel_id = null where pet_id = old.pet_id and responsavel_id = old.user_id;
  return null;
end;
$$;
revoke all on function public.guarda_soltar_cuidados() from public, anon, authenticated;
drop trigger if exists guarda_soltar_cuidados on public.pet_members;
create trigger guarda_soltar_cuidados after delete or update of permissao on public.pet_members
  for each row execute function public.guarda_soltar_cuidados();

-- Avisa a pessoa quando outra deixa um cuidado com ela (Caixa e push: o aviso
-- vai sem pet_id, como os convites). Salvar a rotina distribui vários de uma
-- vez: só o primeiro cria o aviso, e os outros mudam o texto dele.
create or replace function public.guarda_avisar_responsavel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_aviso uuid;
  v_autor text;
begin
  if auth.uid() is null or new.responsavel_id is null or new.responsavel_id = auth.uid() or not new.ativo then return null; end if;
  if tg_op = 'UPDATE' then
    if new.responsavel_id is not distinct from old.responsavel_id and old.ativo then return null; end if;
  end if;
  v_autor := public.guarda_nome(auth.uid());
  select n.id into v_aviso from public.notification_log n
  where n.user_id = new.responsavel_id and n.type = 'guarda' and n.title = 'Cuidado com você' and n.sent_at = now()
  limit 1;
  if v_aviso is not null then
    update public.notification_log set body = v_autor || ' deixou mais de um cuidado com você. Toque para ver.' where id = v_aviso;
    return null;
  end if;
  insert into public.notification_log (user_id, type, title, body, deep_link)
  values (new.responsavel_id, 'guarda', 'Cuidado com você',
          v_autor || ' deixou com você: ' || new.titulo || ' (' || public.guarda_nomes_pets(array[new.pet_id]) || ').', '/lembretes');
  return null;
end;
$$;
revoke all on function public.guarda_avisar_responsavel() from public, anon, authenticated;
drop trigger if exists guarda_avisar_responsavel on public.reminders;
create trigger guarda_avisar_responsavel after insert or update of responsavel_id, ativo on public.reminders
  for each row execute function public.guarda_avisar_responsavel();

-- Quem recebe o aviso do lembrete: o responsável, enquanto tiver acesso ao pet
-- (a guarda pausa sem o Premium do titular); senão, quem criou.
create or replace function public.lembrete_destinatario(p_tutor uuid, p_responsavel uuid, p_pet uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select case when p_responsavel is not null and exists (
      select 1 from public.pets p
      join public.profiles t on t.id = p.tutor_id
      where p.id = p_pet and (p.tutor_id = p_responsavel
        or (t.plano = 'premium' and public.guarda_permissao(p.id, p_responsavel) in ('registrar', 'administrar')))
    ) then p_responsavel else p_tutor end
$$;
revoke all on function public.lembrete_destinatario(uuid, uuid, uuid) from public, anon, authenticated;

create or replace function public.aviso_lembrete_push()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  l record;
  v_token text;
  v_momento timestamptz;
  v_novo timestamptz;
begin
  for l in
    select r.*, d.destino
    from public.reminders r
    cross join lateral (select public.lembrete_destinatario(r.tutor_id, r.responsavel_id, r.pet_id) as destino) d
    where r.ativo
      and r.aviso_antes
      -- Etapas do tipo (1 dia e 2 horas antes), contadas da hora do próprio lembrete.
      and public.aviso_etapa_pendente(r.tipo, r.proxima_em, r.ultimo_aviso_em)
      and exists (
        select 1
        from public.push_tokens t
        where t.tutor_id = d.destino
          and t.ativo
      )
      -- Tela Avisos: tipo desligado não recebe aviso (sem linha = ligado).
      and not exists (
        select 1
        from public.notification_prefs np
        where np.tutor_id = d.destino
          and np.tipo = r.tipo
          and not np.ativo
      )
      -- Tela Avisos: dentro da janela do "Não perturbe", adia para depois
      -- (o lembrete continua pendente e o próximo ciclo envia).
      and not exists (
        select 1
        from public.notification_prefs np
        join public.notification_settings ns on ns.tutor_id = np.tutor_id
        where np.tutor_id = d.destino
          and np.nao_perturbe_inicio is not null
          and np.nao_perturbe_fim is not null
          and (
            case
              when np.nao_perturbe_inicio <= np.nao_perturbe_fim then
                (now() at time zone ns.fuso)::time
                  between np.nao_perturbe_inicio and np.nao_perturbe_fim
              else
                ((now() at time zone ns.fuso)::time >= np.nao_perturbe_inicio
                  or (now() at time zone ns.fuso)::time < np.nao_perturbe_fim)
            end
          )
      )
      -- Modo calmo (noite de fogos): espera a noite passar.
      and not public.em_modo_calmo(d.destino)
    order by r.proxima_em
  loop
    for v_token in
      select t.token
      from public.push_tokens t
      where t.tutor_id = l.destino
        and t.ativo
    loop
      perform net.http_post(
        url := 'https://exp.host/--/api/v2/push/send',
        body := jsonb_build_object(
          'to', v_token,
          'title', l.titulo,
          'body', public.corpo_aviso(l.proxima_em),
          'sound', 'default',
          'data', jsonb_build_object(
            'tipo', 'lembrete',
            'lembrete_tipo', l.tipo,
            'reminder_id', l.id,
            'pet_id', l.pet_id
          )
        ),
        headers := jsonb_build_object('Content-Type', 'application/json')
      );
    end loop;

    -- Marca a etapa enviada. Só na última etapa o lembrete sem repetição encerra.
    update public.reminders
      set ultimo_aviso_em = now(),
          ativo = case when public.aviso_ultima_etapa(l.tipo, l.proxima_em) and (l.repetir is null or l.repetir = 'nao') then false else ativo end
      where id = l.id;

    -- Repetição, depois da última etapa: anda até a próxima ocorrência futura (cobre atrasos longos).
    if public.aviso_ultima_etapa(l.tipo, l.proxima_em) and l.repetir is not null and l.repetir <> 'nao' then
      loop
        select proxima_em into v_momento from public.reminders where id = l.id;
        v_novo := public.proximo_disparo(v_momento, l.repetir, l.intervalo_dias);
        exit when v_novo is null or v_novo <= v_momento;
        update public.reminders set proxima_em = v_novo where id = l.id;
        exit when v_novo > now();
      end loop;
    end if;
  end loop;
end;
$$;

-- O aviso na Caixa acompanha o push e vai para a mesma pessoa. Concluir um
-- cuidado também grava ultimo_aviso_em: isso não é um aviso e não entra na Caixa.
create or replace function public.registrar_aviso_lembrete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null and new.ultimo_aviso_em is distinct from old.ultimo_aviso_em and new.ultimo_aviso_em is not null then
    insert into notification_log (user_id, pet_id, type, title, body, deep_link)
    values (
      public.lembrete_destinatario(new.tutor_id, new.responsavel_id, new.pet_id),
      new.pet_id,
      case when old.tipo = 'vacina' then 'vacina' else 'lembrete' end,
      old.titulo,
      public.corpo_aviso(old.proxima_em),
      '/lembretes'
    );
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
