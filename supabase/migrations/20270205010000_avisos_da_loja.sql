-- Avisos que a loja não pode perder.
-- 1. Emergência a caminho (tipo 'sos') só entrava na caixa de avisos: agora
--    também toca no celular da clínica e no do tutor, quando ela responde.
-- 2. Pedido sem resposta: um lembrete na metade do prazo, antes de vencer.
begin;
create or replace function public.aviso_push()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_token text;
begin
  if not (new.type in ('perdido', 'pedido', 'sos') or (new.type = 'guarda' and new.pet_id is null)) then return new; end if;
  for v_token in select token from push_tokens where tutor_id = new.user_id and ativo loop
    begin
      perform net.http_post(
        url := 'https://exp.host/--/api/v2/push/send',
        body := jsonb_build_object(
          'to', v_token, 'title', new.title, 'body', new.body, 'sound', 'default',
          'priority', case when new.type in ('perdido', 'pedido', 'sos') then 'high' else 'default' end,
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
revoke all on function public.aviso_push() from public, anon, authenticated;

drop trigger if exists notification_log_push_perdido_guarda on public.notification_log;
create trigger notification_log_push_perdido_guarda
  after insert on public.notification_log
  for each row when (new.type in ('perdido', 'guarda', 'pedido', 'sos'))
  execute function public.aviso_push();

alter table public.requests add column if not exists loja_lembrada_em timestamptz;
comment on column public.requests.loja_lembrada_em is 'Quando a loja recebeu o lembrete de responder antes do prazo (um por pedido).';

-- Um lembrete por pedido, quando resta metade do prazo ou menos.
create or replace function public.solicitacoes_lembrar_loja()
returns int language plpgsql security definer set search_path = public as $$
declare r record; v int := 0; v_min int;
begin
  for r in
    select q.id, q.numero, q.store_id, q.expira_em
      from requests q join stores s on s.id = q.store_id
     where q.status = 'enviada' and q.loja_lembrada_em is null and q.expira_em > now()
       -- Prazo menor que isso acaba antes de o lembrete ajudar.
       and s.response_deadline_min >= 10
       and q.expira_em <= now() + make_interval(mins => s.response_deadline_min / 2)
     order by q.expira_em limit 500
     for update of q skip locked
  loop
    update requests set loja_lembrada_em = now() where id = r.id;
    v_min := greatest(ceil(extract(epoch from r.expira_em - now()) / 60)::int, 1);
    insert into notification_log (user_id, type, title, body, deep_link)
    select m.user_id, 'pedido', 'Pedido esperando resposta',
           'O pedido nº ' || r.numero || ' vence em '
             || case when v_min < 60 then v_min || ' min' else round(v_min / 60.0)::int || ' h' end || '. Responda no painel.',
           '/loja-painel/pedido/' || r.id
      from store_members m where m.store_id = r.store_id and m.active;
    v := v + 1;
  end loop;
  return v;
end;
$$;
revoke all on function public.solicitacoes_lembrar_loja() from public, anon, authenticated;
grant execute on function public.solicitacoes_lembrar_loja() to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('petlive-solicitacoes-lembrar') where exists (select 1 from cron.job where jobname = 'petlive-solicitacoes-lembrar');
    perform cron.schedule('petlive-solicitacoes-lembrar', '*/5 * * * *', 'select public.solicitacoes_lembrar_loja()');
  end if;
end $$;
commit;
