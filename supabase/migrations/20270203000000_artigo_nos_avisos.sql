-- Avisos com o artigo certo antes do nome do pet: "Acharam a Nina", "Leram o
-- QR da coleira do Thor". Antes saía sempre no masculino. As quatro funções
-- são as mesmas de antes; só o texto do aviso mudou.

create or replace function public.pet_artigo(p_sexo text) returns text
language sql immutable set search_path = '' as $$
  select case when p_sexo = 'femea' then 'a' else 'o' end
$$;
revoke all on function public.pet_artigo(text) from public, anon, authenticated;

create or replace function public.registrar_aviso_dose()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_remedio text;
  v_pet uuid;
  v_pet_nome text;
  v_sexo text;
  v_tutor uuid;
begin
  if old.confirmada_em is null and new.confirmada_em is not null then
    select m.nome, p.id, p.nome, p.sexo, p.tutor_id
      into v_remedio, v_pet, v_pet_nome, v_sexo, v_tutor
      from medications m join pets p on p.id = m.pet_id
     where m.id = new.medication_id;
    if v_tutor is not null then
      insert into notification_log (user_id, pet_id, type, title, body, deep_link)
      values (
        v_tutor,
        v_pet,
        'dose',
        v_remedio || ' ' || case when v_pet_nome is null then '' else 'd' || public.pet_artigo(v_sexo) || ' ' || v_pet_nome || ' ' end || 'dado',
        'Marcado às ' || to_char(new.confirmada_em at time zone 'America/Sao_Paulo', 'HH24:MI')
          || case when new.origem = 'notificacao' then ' pela notificação.' else '.' end,
        '/pet/' || v_pet || '/medicamentos'
      );
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.qr_enviar_localizacao(p_codigo text, p_lat double precision, p_lng double precision,
  p_precisao int default null, p_mensagem text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  q public.pet_qr_settings;
  p public.pets;
  v_ip text;
  v_chave text;
  v_total int;
  v_id uuid;
  v_dest uuid;
begin
  -- Até 5 envios por hora por origem, sem guardar o IP em claro.
  v_ip := coalesce(split_part(nullif(current_setting('request.headers', true), '')::jsonb->>'x-forwarded-for', ',', 1), 'local');
  v_chave := encode(digest(v_ip || 'petlive-qr-local', 'sha256'), 'hex');
  insert into public.qr_limites (chave, janela, total) values (v_chave, date_trunc('hour', now()), 1)
  on conflict (chave) do update set janela = excluded.janela,
    total = case when qr_limites.janela = excluded.janela then qr_limites.total + 1 else 1 end
  returning total into v_total;
  if v_total > 5 then return jsonb_build_object('limite', true); end if;

  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return jsonb_build_object('enviado', false, 'motivo', 'posicao');
  end if;
  select * into q from public.pet_qr_settings where code = p_codigo and active;
  select * into p from public.pets where id = q.pet_id and ativo and not em_memoria;
  if p.id is null then return jsonb_build_object('enviado', false, 'motivo', 'qr'); end if;

  insert into public.qr_localizacoes (pet_id, lat, lng, precisao_m, mensagem)
  values (p.id, p_lat, p_lng, least(greatest(coalesce(p_precisao, 0), 0), 100000),
          nullif(left(btrim(coalesce(p_mensagem, '')), 200), ''))
  returning id into v_id;

  -- O titular e quem divide a guarda (com o Premium do titular) recebem o aviso.
  for v_dest in
    select p.tutor_id
    union
    select m.user_id from public.pet_members m join public.profiles pr on pr.id = p.tutor_id
    where m.pet_id = p.id and pr.plano = 'premium'
  loop
    insert into public.notification_log (user_id, pet_id, type, title, body, deep_link)
    values (v_dest, p.id, 'sistema', 'Acharam ' || public.pet_artigo(p.sexo) || ' ' || p.nome,
            'Alguém escaneou o QR da coleira e enviou a localização. Toque para ver no mapa.',
            '/pet/' || p.id || '/achado');
  end loop;
  return jsonb_build_object('enviado', true);
end;
$$;

create or replace function public.perdido_avistar(p_alert uuid, p_lat double precision, p_lng double precision,
  p_visto_em timestamptz default now(), p_mensagem text default null, p_com_a_pessoa boolean default false, p_foto_path text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a public.lost_alerts;
  -- Com o artigo: "a Nina", "o Thor".
  v_nome text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para avisar.' using errcode = '42501'; end if;
  select * into a from public.lost_alerts where id = p_alert and status = 'ativo';
  if a.id is null then raise exception 'Este alerta já foi encerrado.' using errcode = '22023'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Envie onde você viu o pet.' using errcode = '22023';
  end if;
  if p_foto_path is not null and split_part(p_foto_path, '/', 1) <> auth.uid()::text then
    raise exception 'Foto inválida.' using errcode = '22023';
  end if;
  if (select count(*) from public.lost_alert_sightings where autor_id = auth.uid() and criado_em > now() - interval '1 hour') >= 10 then
    raise exception 'Muitos avisos seguidos. Aguarde um pouco.' using errcode = '23514';
  end if;
  insert into public.lost_alert_sightings (alert_id, autor_id, lat, lng, visto_em, mensagem, foto_path, com_a_pessoa, origem)
  values (a.id, auth.uid(), p_lat, p_lng, least(coalesce(p_visto_em, now()), now()),
          nullif(left(btrim(coalesce(p_mensagem, '')), 300), ''), p_foto_path, coalesce(p_com_a_pessoa, false), 'app');
  select public.pet_artigo(sexo) || ' ' || nome into v_nome from public.pets where id = a.pet_id;
  perform public.perdido_avisar_tutor(a.id,
    case when p_com_a_pessoa then 'Acharam ' || v_nome else 'Alguém viu ' || v_nome end,
    case when p_com_a_pessoa then 'Uma pessoa está com ' || v_nome || '. Toque para ver onde.' else 'Toque para ver no mapa onde foi.' end);
  return jsonb_build_object('enviado', true);
end;
$$;

create or replace function public.qr_pet_publico(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_resposta jsonb;
  v_pet uuid;
  -- Com a preposição: "da Nina", "do Thor".
  v_nome text;
  v_dest uuid;
begin
  v_resposta := public.qr_pet_publico_sem_aviso(p_codigo);
  if not coalesce((v_resposta->>'valido')::boolean, false) then return v_resposta; end if;

  select q.pet_id, 'd' || public.pet_artigo(p.sexo) || ' ' || p.nome into v_pet, v_nome
  from public.pet_qr_settings q join public.pets p on p.id = q.pet_id
  where q.code = p_codigo and q.active;
  if v_pet is null then return v_resposta; end if;
  -- Quem cuida do pet abrindo o próprio QR (para conferir) não conta.
  if auth.uid() is not null and public.is_pet_owner(v_pet) then return v_resposta; end if;

  -- Um aviso a cada 30 minutos por pet: a mesma pessoa recarregando a página não gera vários.
  perform 1 from public.pets where id = v_pet for update;
  if not exists (select 1 from public.qr_leituras where pet_id = v_pet and criado_em > now() - interval '30 minutes') then
    for v_dest in select public.qr_destinos(v_pet) loop
      insert into public.notification_log (user_id, pet_id, type, title, body, deep_link)
      values (v_dest, v_pet, 'qr', 'Leram o QR da coleira ' || v_nome,
              'Alguém abriu a página ' || v_nome || ' pelo QR agora. Se a pessoa enviar a localização, você recebe outro aviso.',
              '/pet/' || v_pet || '/achado');
    end loop;
  end if;
  insert into public.qr_leituras (pet_id) values (v_pet);
  return v_resposta;
end;
$$;

notify pgrst, 'reload schema';
