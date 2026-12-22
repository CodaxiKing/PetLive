-- Alerta de calor e clima pela região do celular.
--
-- * clima_prefs: a região aproximada (grade de 0,05 grau, perto de 5 km) e o
--   que o tutor quer receber. É opt-in, sem histórico de lugares. A região do
--   celular vence em 30 dias sem abrir o app; a cidade escolhida à mão, não.
-- * clima_previsao: previsão guardada por ponto da grade, sem ligação com o
--   tutor. Vários tutores perto usam a mesma consulta ao serviço de clima.
-- * clima_avisos: um aviso de cada tipo por dia.
-- A função de borda "clima" busca a previsão e decide os avisos
-- (supabase/functions/_shared/clima.ts); aqui ficam os dados e os limites.
begin;

alter table public.notification_log drop constraint if exists notification_log_type_check;
alter table public.notification_log add constraint notification_log_type_check
  check (type in ('lembrete', 'vacina', 'dose', 'peso', 'sistema', 'campanha', 'guarda', 'perdido', 'comunidade', 'pedido', 'pagamento', 'sos', 'qr', 'clima'));

create table public.clima_prefs (
  tutor_id uuid primary key references public.profiles (id) on delete cascade,
  celula text not null,
  lat numeric(5, 2) not null check (lat between -90 and 90),
  lng numeric(5, 2) not null check (lng between -180 and 180),
  nome text not null check (char_length(nome) between 2 and 80),
  origem text not null check (origem in ('celular', 'cidade')),
  fuso text not null default 'America/Sao_Paulo',
  calor boolean not null default true,
  extremo boolean not null default true,
  chuva boolean not null default true,
  frio boolean not null default false,
  hora_manha smallint not null default 7 check (hora_manha in (6, 7, 8)),
  pets_desligados uuid[] not null default '{}',
  -- Quantas vezes a região mudou hoje: evita consultas sem fim ao serviço.
  trocas smallint not null default 1,
  trocas_dia date not null default current_date,
  atualizado_em timestamptz not null default now(),
  expira_em timestamptz,
  check ((origem = 'celular') = (expira_em is not null))
);
create index clima_prefs_celula on public.clima_prefs (celula);

create table public.clima_previsao (
  celula text primary key,
  lat numeric(5, 2) not null,
  lng numeric(5, 2) not null,
  horas jsonb not null default '[]',
  modificado text,
  buscado_em timestamptz not null default now(),
  expira_em timestamptz not null default now()
);

create table public.clima_avisos (
  tutor_id uuid not null references public.profiles (id) on delete cascade,
  dia date not null,
  tipo text not null check (tipo in ('calor', 'extremo', 'chuva', 'frio')),
  enviado_em timestamptz not null default now(),
  primary key (tutor_id, dia, tipo)
);

alter table public.clima_prefs enable row level security;
alter table public.clima_previsao enable row level security;
alter table public.clima_avisos enable row level security;
revoke all on public.clima_prefs, public.clima_previsao, public.clima_avisos from public, anon, authenticated;
grant select on public.clima_prefs to authenticated;
create policy "clima_prefs: tutor lê" on public.clima_prefs for select to authenticated using (tutor_id = auth.uid());
grant all on public.clima_prefs, public.clima_previsao, public.clima_avisos to service_role;

-- ============================================================
-- O que o tutor muda
-- ============================================================
create function public.clima_regiao_definir(p_lat numeric, p_lng numeric, p_nome text, p_origem text, p_fuso text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_tutor uuid := auth.uid();
  v_lat numeric(5, 2);
  v_lng numeric(5, 2);
  v_celula text;
  v_nome text := left(trim(coalesce(p_nome, '')), 80);
  v_fuso text;
begin
  if v_tutor is null then raise exception 'Entre na sua conta.'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Região inválida.';
  end if;
  if p_origem is null or p_origem not in ('celular', 'cidade') then raise exception 'Região inválida.'; end if;
  if char_length(v_nome) < 2 then v_nome := 'Sua região'; end if;
  select name into v_fuso from pg_catalog.pg_timezone_names where name = p_fuso;
  v_lat := round(p_lat * 20) / 20;
  v_lng := round(p_lng * 20) / 20;
  v_celula := v_lat || ',' || v_lng;

  insert into clima_prefs as c (tutor_id, celula, lat, lng, nome, origem, fuso, expira_em)
  values (v_tutor, v_celula, v_lat, v_lng, v_nome, p_origem, coalesce(v_fuso, 'America/Sao_Paulo'),
    case when p_origem = 'celular' then now() + interval '30 days' end)
  on conflict (tutor_id) do update set
    celula = excluded.celula, lat = excluded.lat, lng = excluded.lng, nome = excluded.nome, origem = excluded.origem,
    fuso = excluded.fuso, expira_em = excluded.expira_em, atualizado_em = now(),
    trocas = case when c.celula = excluded.celula then c.trocas when c.trocas_dia = current_date then c.trocas + 1 else 1 end,
    trocas_dia = case when c.celula = excluded.celula then c.trocas_dia else current_date end;
  if exists (select 1 from clima_prefs where tutor_id = v_tutor and trocas_dia = current_date and trocas > 20) then
    raise exception 'Você já mudou de região muitas vezes hoje. Tente de novo amanhã.';
  end if;
end;
$$;

create function public.clima_prefs_salvar(p_calor boolean, p_extremo boolean, p_chuva boolean, p_frio boolean, p_hora integer, p_pets_desligados uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if p_hora is null or p_hora not in (6, 7, 8) then raise exception 'Escolha um horário disponível.'; end if;
  if coalesce(cardinality(p_pets_desligados), 0) > 100 then raise exception 'Lista de pets inválida.'; end if;
  update clima_prefs set
    calor = coalesce(p_calor, calor), extremo = coalesce(p_extremo, extremo), chuva = coalesce(p_chuva, chuva), frio = coalesce(p_frio, frio),
    hora_manha = p_hora, pets_desligados = coalesce(p_pets_desligados, '{}')
  where tutor_id = auth.uid();
  if not found then raise exception 'Escolha a sua região primeiro.'; end if;
end;
$$;

/** Desliga os alertas e apaga a região. */
create function public.clima_desligar()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  delete from clima_prefs where tutor_id = auth.uid();
end;
$$;

-- ============================================================
-- O que a função de borda usa (chave de serviço)
-- ============================================================

/** Região, escolhas, pets e avisos de hoje de um tutor. Nulo sem região. */
create function public.clima_contexto(p_tutor uuid, p_agora timestamptz default now())
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'tutor_id', c.tutor_id, 'celula', c.celula, 'lat', c.lat, 'lng', c.lng, 'nome', c.nome, 'origem', c.origem, 'fuso', c.fuso,
    'calor', c.calor, 'extremo', c.extremo, 'chuva', c.chuva, 'frio', c.frio, 'hora_manha', c.hora_manha,
    'silencio', case when np.inicio is null or np.fim is null or np.inicio = np.fim then false
      when np.inicio < np.fim then l.agora::time >= np.inicio and l.agora::time < np.fim
      else l.agora::time >= np.inicio or l.agora::time < np.fim end,
    'calmo', public.em_modo_calmo(c.tutor_id),
    'enviados', coalesce((select jsonb_agg(a.tipo) from clima_avisos a where a.tutor_id = c.tutor_id and a.dia = l.agora::date), '[]'::jsonb),
    'pets', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'especie', p.especie, 'raca', p.raca, 'sexo', p.sexo,
        'idoso', exists (select 1 from senior s where s.pet_id = p.id), 'avisar', not (p.id = any (c.pets_desligados))) order by p.nome, p.id)
      from pets p
      where p.ativo and not p.em_memoria and (p.tutor_id = c.tutor_id or exists (
        select 1 from pet_members m join profiles d on d.id = p.tutor_id
        where m.pet_id = p.id and m.user_id = c.tutor_id and d.plano = 'premium'))
    ), '[]'::jsonb)
  )
  from clima_prefs c
  cross join lateral (select p_agora at time zone c.fuso as agora) l
  -- Tela Avisos: sem nada salvo vale o padrão, das 22h às 7h.
  cross join lateral (
    select case when count(*) = 0 then time '22:00' else min(n.nao_perturbe_inicio) end as inicio,
      case when count(*) = 0 then time '07:00' else min(n.nao_perturbe_fim) end as fim
    from notification_prefs n where n.tutor_id = c.tutor_id
  ) np
  where c.tutor_id = p_tutor and (c.expira_em is null or c.expira_em > p_agora)
$$;

/** Apaga o que venceu e devolve os pontos com previsão velha, os mais antigos primeiro. */
create function public.clima_pendentes(p_limite integer default 500)
returns table (celula text, lat numeric, lng numeric) language plpgsql security definer set search_path = public as $$
begin
  delete from clima_prefs c where c.expira_em <= now();
  delete from clima_avisos a where a.enviado_em < now() - interval '30 days';
  delete from clima_previsao v where v.buscado_em < now() - interval '2 days';
  return query
    select distinct on (v.buscado_em, c.celula) c.celula, c.lat, c.lng
    from clima_prefs c
    join profiles p on p.id = c.tutor_id and coalesce(p.notificacoes_ativas, true)
    left join clima_previsao v on v.celula = c.celula
    where c.calor or c.extremo or c.chuva or c.frio
    group by v.buscado_em, v.expira_em, c.celula, c.lat, c.lng
    having v.buscado_em is null or (v.expira_em <= now() and v.buscado_em <= now() - interval '50 minutes')
    order by v.buscado_em nulls first, c.celula
    limit greatest(1, least(coalesce(p_limite, 500), 1000));
end;
$$;

/** Página de tutores que podem receber aviso agora (fora do Não perturbe). */
create function public.clima_para_avisar(p_depois uuid default null, p_limite integer default 200, p_agora timestamptz default now())
returns jsonb language sql stable security definer set search_path = public as $$
  with pagina as (
    select c.tutor_id from clima_prefs c join profiles p on p.id = c.tutor_id
    where coalesce(p.notificacoes_ativas, true) and (p_depois is null or c.tutor_id > p_depois)
      and (c.calor or c.extremo or c.chuva or c.frio)
    order by c.tutor_id limit greatest(1, least(coalesce(p_limite, 200), 500))
  )
  select jsonb_build_object(
    'ultimo', (select tutor_id from pagina order by tutor_id desc limit 1),
    'itens', coalesce((select jsonb_agg(x.c) from (select public.clima_contexto(tutor_id, p_agora) c from pagina) x
      where x.c is not null and not (x.c ->> 'silencio')::boolean and jsonb_array_length(x.c -> 'pets') > 0), '[]'::jsonb))
$$;

/** Registra e envia, no máximo um de cada tipo por dia. Devolve se enviou. */
create function public.clima_avisar(p_tutor uuid, p_tipo text, p_titulo text, p_corpo text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into clima_avisos (tutor_id, dia, tipo)
  select c.tutor_id, (now() at time zone c.fuso)::date, p_tipo from clima_prefs c where c.tutor_id = p_tutor
  on conflict do nothing;
  if not found then return false; end if;
  perform public.avisar_tutor(p_tutor, null, 'clima', p_titulo, p_corpo, '/clima');
  return true;
end;
$$;

revoke all on function public.clima_regiao_definir(numeric, numeric, text, text, text), public.clima_desligar(),
  public.clima_prefs_salvar(boolean, boolean, boolean, boolean, integer, uuid[]),
  public.clima_contexto(uuid, timestamptz), public.clima_pendentes(integer),
  public.clima_para_avisar(uuid, integer, timestamptz), public.clima_avisar(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.clima_regiao_definir(numeric, numeric, text, text, text), public.clima_desligar(),
  public.clima_prefs_salvar(boolean, boolean, boolean, boolean, integer, uuid[]) to authenticated;
grant execute on function public.clima_contexto(uuid, timestamptz), public.clima_pendentes(integer),
  public.clima_para_avisar(uuid, integer, timestamptz), public.clima_avisar(uuid, text, text, text) to service_role;

-- ============================================================
-- Exportação LGPD: ganha a região e os avisos de clima
-- ============================================================
alter function public.exportar_meus_dados() rename to exportar_meus_dados_sem_clima;
revoke all on function public.exportar_meus_dados_sem_clima() from public, anon, authenticated;
create function public.exportar_meus_dados() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  return public.exportar_meus_dados_sem_clima() || jsonb_build_object(
    'clima_regiao', (select to_jsonb(c) - 'trocas' - 'trocas_dia' from public.clima_prefs c where c.tutor_id = auth.uid()),
    'clima_avisos', (select coalesce(jsonb_agg(to_jsonb(a) order by a.enviado_em), '[]'::jsonb) from public.clima_avisos a where a.tutor_id = auth.uid()));
end;
$$;
revoke all on function public.exportar_meus_dados() from public, anon;
grant execute on function public.exportar_meus_dados() to authenticated;

-- Duas vezes por hora, fora da hora cheia (pedido do serviço de clima).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('petlive-clima', '13,43 * * * *', $job$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/clima',
        headers := jsonb_build_object('Content-Type', 'application/json',
          'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')),
        body := '{}'::jsonb, timeout_milliseconds := 120000)
      where exists (select 1 from vault.decrypted_secrets where name = 'project_url')
        and exists (select 1 from public.clima_prefs);
    $job$);
  end if;
end $$;

commit;
