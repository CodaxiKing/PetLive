-- PetLive: foto do lugar enviada por quem usa o app, com aprovação da equipe.
-- O original fica no bucket privado "lugares-envios". Ao aprovar, o painel
-- grava no bucket público "lugares" duas versões novas e menores (a da ficha e
-- a da bolinha do mapa), sem os metadados da câmera (que podem ter o GPS).
-- As pastas são por conta: a exclusão de conta (LGPD) apaga os arquivos.

create table public.fotos_lugar (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  caminho text not null unique check (char_length(caminho) between 40 and 200),
  status text not null default 'em_analise' check (status in ('em_analise', 'aprovada', 'recusada', 'removida')),
  motivo text check (char_length(motivo) <= 200),
  criado_em timestamptz not null default now(),
  revisado_em timestamptz
);
comment on table public.fotos_lugar is
  'Fotos de lugares enviadas pelo app. Só as aprovadas aparecem no mapa; vale a mais recente.';

create index fotos_lugar_publicadas on public.fotos_lugar (place_id, revisado_em desc) where status = 'aprovada';
create index fotos_lugar_fila on public.fotos_lugar (criado_em) where status = 'em_analise';
create index fotos_lugar_autor on public.fotos_lugar (user_id, criado_em desc);
-- Uma foto por vez na fila, por pessoa e lugar.
create unique index fotos_lugar_uma_em_analise on public.fotos_lugar (user_id, place_id) where status = 'em_analise';

alter table public.fotos_lugar enable row level security;
revoke all on public.fotos_lugar from public, anon, authenticated;
grant select on public.fotos_lugar to authenticated;
grant all on public.fotos_lugar to service_role;
create policy "fotos_lugar: autor le as suas" on public.fotos_lugar
  for select to authenticated using (user_id = auth.uid());

-- ============================================================
-- Arquivos
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('lugares-envios', 'lugares-envios', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('lugares', 'lugares', true, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

-- O nome no bucket público só vale para uma foto que ainda está na fila.
create or replace function public.foto_lugar_publicavel(p_nome text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.admin_papel() in ('super', 'moderacao'), false) and exists (
    select 1 from fotos_lugar f
    where f.status = 'em_analise'
      and p_nome in (f.user_id || '/' || f.id || '.jpg', f.user_id || '/' || f.id || '-mini.jpg'));
$$;
revoke all on function public.foto_lugar_publicavel(text) from public, anon;
grant execute on function public.foto_lugar_publicavel(text) to authenticated;

create policy "lugares-envios: enviar na própria pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'lugares-envios' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "lugares-envios: autor e equipe leem" on storage.objects for select to authenticated
  using (bucket_id = 'lugares-envios'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.admin_papel() in ('super', 'moderacao')));
-- O autor só apaga envio que não chegou à fila; a equipe apaga depois de decidir.
create policy "lugares-envios: apagar sobras" on storage.objects for delete to authenticated
  using (bucket_id = 'lugares-envios' and (
    ((storage.foldername(name))[1] = auth.uid()::text
      and not exists (select 1 from public.fotos_lugar f where f.caminho = name))
    or public.admin_papel() in ('super', 'moderacao')));
create policy "lugares: equipe publica" on storage.objects for insert to authenticated
  with check (bucket_id = 'lugares' and public.foto_lugar_publicavel(name));
create policy "lugares: equipe le" on storage.objects for select to authenticated
  using (bucket_id = 'lugares' and public.admin_papel() in ('super', 'moderacao'));
create policy "lugares: equipe apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'lugares' and public.admin_papel() in ('super', 'moderacao'));

-- ============================================================
-- App
-- ============================================================
create or replace function public.enviar_foto_lugar(p_lugar uuid, p_caminho text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  if not exists (select 1 from places where id = p_lugar) then
    raise exception 'Este lugar não está mais no mapa.' using errcode = '22023';
  end if;
  if p_caminho is null or split_part(p_caminho, '/', 1) <> auth.uid()::text
     or not exists (select 1 from storage.objects where bucket_id = 'lugares-envios' and name = p_caminho) then
    raise exception 'Foto inválida.' using errcode = '22023';
  end if;
  if (select count(*) from fotos_lugar where user_id = auth.uid() and criado_em > now() - interval '1 day') >= 5 then
    raise exception 'Você já enviou 5 fotos hoje. Tente amanhã.' using errcode = '23514';
  end if;
  insert into fotos_lugar (place_id, user_id, caminho) values (p_lugar, auth.uid(), p_caminho)
  on conflict (user_id, place_id) where status = 'em_analise' do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'Sua foto deste lugar já está em análise.' using errcode = '23505';
  end if;
  return v_id;
end;
$$;

-- A foto atual de cada lugar (a aprovada mais recente). O mini é o mesmo nome com "-mini".
create or replace function public.fotos_lugares(p_ids uuid[])
returns table (lugar_id uuid, caminho text)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  if p_ids is null or cardinality(p_ids) > 200 then
    raise exception 'Lista de lugares inválida.' using errcode = '22023';
  end if;
  return query
    select distinct on (f.place_id) f.place_id, f.user_id || '/' || f.id || '.jpg'
    from fotos_lugar f
    where f.place_id = any (p_ids) and f.status = 'aprovada'
    order by f.place_id, f.revisado_em desc, f.id;
end;
$$;

-- ============================================================
-- Moderação
-- ============================================================
create or replace function public.admin_fotos_lugar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_exigir(array['moderacao']);
  return jsonb_build_object(
    'em_analise', (select count(*) from fotos_lugar where status = 'em_analise'),
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'user_id', x.user_id, 'caminho', x.caminho, 'status', x.status, 'criado_em', x.criado_em,
        'lugar', p.nome, 'categoria', p.categoria, 'endereco', p.endereco, 'lat', p.lat, 'lng', p.lng,
        'autor', public.comunidade_nome(x.user_id),
        'tem_foto', exists (select 1 from fotos_lugar o where o.place_id = x.place_id and o.status = 'aprovada' and o.id <> x.id)
      ) order by x.status = 'em_analise' desc, case when x.status = 'em_analise' then x.criado_em end, x.revisado_em desc)
      from (
        (select * from fotos_lugar where status = 'em_analise' order by criado_em limit 60)
        union all
        (select * from fotos_lugar where status = 'aprovada' order by revisado_em desc limit 30)
      ) x join places p on p.id = x.place_id), '[]'::jsonb));
end;
$$;

create or replace function public.admin_foto_lugar_decidir(p_id uuid, p_decisao text, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  f public.fotos_lugar;
  v_lugar text;
  v_motivo text := left(btrim(coalesce(p_motivo, '')), 200);
begin
  perform public.admin_exigir(array['moderacao']);
  if p_decisao is null or p_decisao not in ('aprovar', 'recusar', 'remover') then
    raise exception 'Decisão inválida.' using errcode = '22023';
  end if;
  select * into f from fotos_lugar where id = p_id for update;
  if not found then raise exception 'Foto não encontrada.' using errcode = '22023'; end if;
  if (p_decisao = 'remover') <> (f.status = 'aprovada') or f.status in ('recusada', 'removida') then
    raise exception 'Esta foto já foi revisada.' using errcode = '22023';
  end if;
  if p_decisao <> 'aprovar' and char_length(v_motivo) < 3 then
    raise exception 'Diga o motivo: quem enviou vê no app.' using errcode = '22023';
  end if;
  if p_decisao = 'aprovar' and (
    select count(*) from storage.objects
    where bucket_id = 'lugares' and name in (f.user_id || '/' || f.id || '.jpg', f.user_id || '/' || f.id || '-mini.jpg')) <> 2 then
    raise exception 'A foto ainda não foi publicada. Tente de novo.' using errcode = '22023';
  end if;

  update fotos_lugar
     set status = case p_decisao when 'aprovar' then 'aprovada' when 'recusar' then 'recusada' else 'removida' end,
         motivo = case when p_decisao = 'aprovar' then null else v_motivo end,
         revisado_em = now()
   where id = p_id;

  select nome into v_lugar from places where id = f.place_id;
  insert into notification_log (user_id, type, title, body)
  values (f.user_id, 'sistema',
    case p_decisao when 'aprovar' then 'Sua foto está no mapa' when 'recusar' then 'Sua foto não foi aprovada' else 'Sua foto saiu do mapa' end,
    case when p_decisao = 'aprovar' then 'Obrigado! A foto de ' || v_lugar || ' já aparece para todo mundo.'
         else 'Foto de ' || v_lugar || ': ' || v_motivo end);
  perform public.admin_registrar(
    case p_decisao when 'aprovar' then 'aprovou a foto do lugar' when 'recusar' then 'recusou a foto do lugar' else 'removeu a foto do lugar' end,
    'foto_lugar', v_lugar, jsonb_build_object('id', p_id, 'motivo', v_motivo));
end;
$$;

revoke all on function public.enviar_foto_lugar(uuid, text), public.fotos_lugares(uuid[]),
  public.admin_fotos_lugar(), public.admin_foto_lugar_decidir(uuid, text, text) from public, anon;
grant execute on function public.enviar_foto_lugar(uuid, text), public.fotos_lugares(uuid[]),
  public.admin_fotos_lugar(), public.admin_foto_lugar_decidir(uuid, text, text) to authenticated;

-- ============================================================
-- Exportação LGPD: o exportador atual continua valendo e ganha as fotos
-- ============================================================
alter function public.exportar_meus_dados() rename to exportar_meus_dados_sem_fotos_lugar;
revoke all on function public.exportar_meus_dados_sem_fotos_lugar() from public, anon, authenticated;

create function public.exportar_meus_dados() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_tutor uuid := auth.uid();
begin
  if v_tutor is null then raise exception 'Entre na sua conta.'; end if;
  return public.exportar_meus_dados_sem_fotos_lugar() || jsonb_build_object(
    'fotos_lugares', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'lugar', p.nome, 'arquivo', f.caminho, 'status', f.status, 'motivo', f.motivo, 'enviada_em', f.criado_em, 'revisada_em', f.revisado_em
      ) order by f.criado_em, f.id), '[]'::jsonb)
      from public.fotos_lugar f join public.places p on p.id = f.place_id
      where f.user_id = v_tutor
    )
  );
end;
$$;
revoke all on function public.exportar_meus_dados() from public, anon;
grant execute on function public.exportar_meus_dados() to authenticated;
