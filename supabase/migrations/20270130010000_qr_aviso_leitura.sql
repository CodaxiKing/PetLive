-- QR da coleira: aviso ao tutor (board "Conferir e completar o aviso ao
-- tutor quando o QR da coleira é lido").
--
-- O que faltava:
-- 1. O envio de localização gerava aviso do tipo 'sistema', que fica só na
--    Caixa: não chegava push no celular. Agora é do tipo 'qr', com push de
--    prioridade alta.
-- 2. A simples leitura do QR (alguém abriu a página do pet) não avisava
--    ninguém. Agora avisa, no máximo uma vez a cada 30 minutos por pet, e
--    guarda a leitura (sem IP nem posição) por 30 dias.

alter table public.notification_log drop constraint if exists notification_log_type_check;
alter table public.notification_log add constraint notification_log_type_check
  check (type in ('lembrete', 'vacina', 'dose', 'peso', 'sistema', 'campanha', 'guarda', 'perdido', 'comunidade', 'pedido', 'pagamento', 'sos', 'qr'));

-- Leituras do QR: só quando foi lido, para o tutor ver no app.
create table if not exists public.qr_leituras (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  criado_em timestamptz not null default now()
);
create index if not exists qr_leituras_pet on public.qr_leituras (pet_id, criado_em desc);
alter table public.qr_leituras enable row level security;
revoke all on public.qr_leituras from public, anon, authenticated;
grant select on public.qr_leituras to authenticated;
drop policy if exists "qr_leituras: quem cuida do pet lê" on public.qr_leituras;
create policy "qr_leituras: quem cuida do pet lê" on public.qr_leituras
  for select to authenticated using (public.is_pet_owner(pet_id));

-- Quem recebe o aviso do QR: o titular e quem divide a guarda (com o Premium do titular),
-- como no envio de localização.
create or replace function public.qr_destinos(p_pet uuid)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.tutor_id from public.pets p where p.id = p_pet
  union
  select m.user_id
  from public.pet_members m
  join public.pets p on p.id = m.pet_id
  join public.profiles pr on pr.id = p.tutor_id
  where m.pet_id = p_pet and pr.plano = 'premium'
$$;
revoke all on function public.qr_destinos(uuid) from public, anon, authenticated;

-- Push dos avisos do QR, com os aparelhos ativos da conta (mesmo envio dos avisos de pet perdido).
create or replace function public.aviso_push_qr()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_token text;
begin
  for v_token in select token from public.push_tokens where tutor_id = new.user_id and ativo loop
    begin
      perform net.http_post(
        url := 'https://exp.host/--/api/v2/push/send',
        body := jsonb_build_object(
          'to', v_token, 'title', new.title, 'body', new.body, 'sound', 'default', 'priority', 'high',
          'data', jsonb_build_object('tipo', new.type, 'url', coalesce(new.deep_link, '/avisos/caixa'), 'aviso_id', new.id)
        ),
        headers := jsonb_build_object('Content-Type', 'application/json')
      );
    exception when others then
      -- Sem push (pg_net fora do ar), o aviso continua na Caixa.
      null;
    end;
  end loop;
  return new;
end;
$$;
revoke all on function public.aviso_push_qr() from public, anon, authenticated;

drop trigger if exists notification_log_push_qr on public.notification_log;
create trigger notification_log_push_qr
  after insert on public.notification_log
  for each row when (new.type = 'qr')
  execute function public.aviso_push_qr();

-- Localização enviada pelo QR: o aviso passa a ser do tipo 'qr' (com push).
create or replace function public.qr_localizacao_aviso_tipo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.type = 'sistema' and new.pet_id is not null and new.deep_link = '/pet/' || new.pet_id || '/achado' then
    new.type := 'qr';
  end if;
  return new;
end;
$$;
revoke all on function public.qr_localizacao_aviso_tipo() from public, anon, authenticated;
drop trigger if exists notification_log_qr_tipo on public.notification_log;
create trigger notification_log_qr_tipo
  before insert on public.notification_log
  for each row when (new.type = 'sistema')
  execute function public.qr_localizacao_aviso_tipo();

-- Leitura do QR: o exportador público atual continua valendo e passa a avisar.
do $$
begin
  if to_regprocedure('public.qr_pet_publico_sem_aviso(text)') is null then
    alter function public.qr_pet_publico(text) rename to qr_pet_publico_sem_aviso;
  end if;
end $$;
revoke all on function public.qr_pet_publico_sem_aviso(text) from public, anon, authenticated;

create or replace function public.qr_pet_publico(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_resposta jsonb;
  v_pet uuid;
  v_nome text;
  v_dest uuid;
begin
  v_resposta := public.qr_pet_publico_sem_aviso(p_codigo);
  if not coalesce((v_resposta->>'valido')::boolean, false) then return v_resposta; end if;

  select q.pet_id, p.nome into v_pet, v_nome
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
      values (v_dest, v_pet, 'qr', 'Leram o QR da coleira do ' || v_nome,
              'Alguém abriu a página do ' || v_nome || ' pelo QR agora. Se a pessoa enviar a localização, você recebe outro aviso.',
              '/pet/' || v_pet || '/achado');
    end loop;
  end if;
  insert into public.qr_leituras (pet_id) values (v_pet);
  return v_resposta;
end;
$$;
revoke all on function public.qr_pet_publico(text) from public;
grant execute on function public.qr_pet_publico(text) to anon, authenticated;

-- Leituras são dado de uso: ficam só 30 dias, como os locais.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('petlive-qr-leituras-retencao') where exists (select 1 from cron.job where jobname = 'petlive-qr-leituras-retencao');
    perform cron.schedule('petlive-qr-leituras-retencao', '55 6 * * *',
      $job$ delete from public.qr_leituras where criado_em < now() - interval '30 days' $job$);
  end if;
end $$;

notify pgrst, 'reload schema';
