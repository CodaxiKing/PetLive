-- Agendamentos passam a mandar a chave no cabeçalho apikey.
--
-- As chaves novas do Supabase (sb_secret_...) não são JWT: a documentação
-- pede que vão em "apikey", não em "Authorization: Bearer". As funções
-- chamadas (lgpd-delete, sync-app-reviews) conferem a chave no código
-- (_shared/chaves.ts) e aceitam a nova e, enquanto existir, a legada.
-- O segredo do Vault continua com o nome service_role_key.
begin;

create or replace function public.lgpd_worker_disparar() returns void
language plpgsql security definer set search_path=public as $$
declare v_url text;v_chave text;
begin
 if not exists(select 1 from public.lgpd_worker_config where id and ativo) then return;end if;
 if to_regclass('vault.decrypted_secrets') is null then raise exception 'Configure o Vault do worker.';end if;
 execute 'select decrypted_secret from vault.decrypted_secrets where name=''project_url'' limit 1' into v_url;
 execute 'select decrypted_secret from vault.decrypted_secrets where name=''service_role_key'' limit 1' into v_chave;
 if v_url is null or v_url !~ '^https://[a-z0-9-]+\.supabase\.co$' or coalesce(length(v_chave),0)<20 then
  raise exception 'Configuração do worker indisponível.';
 end if;
 -- Segredo só no cabeçalho apikey; destino restrito ao endpoint hosted Supabase.
 execute 'select net.http_post(url := $1,body := ''{}''::jsonb,headers := $2,timeout_milliseconds := 120000)'
 using v_url||'/functions/v1/lgpd-delete',jsonb_build_object('Content-Type','application/json','apikey',v_chave);
end $$;
revoke all on function public.lgpd_worker_disparar() from public,anon,authenticated;
grant execute on function public.lgpd_worker_disparar() to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- O job diário antigo (20261024030000) foi substituído pelo petlive-lgpd-delete-v2.
    perform cron.unschedule('petlive-lgpd-delete') where exists (select 1 from cron.job where jobname = 'petlive-lgpd-delete');

    if exists (select 1 from cron.job where jobname = 'petlive-sync-app-reviews') then
      perform cron.unschedule('petlive-sync-app-reviews');
      perform cron.schedule('petlive-sync-app-reviews', '23 * * * *', $job$
        select net.http_post(
          url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/sync-app-reviews',
          headers := jsonb_build_object('Content-Type', 'application/json',
            'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')),
          body := '{}'::jsonb)
        where exists (select 1 from vault.decrypted_secrets where name = 'project_url');
      $job$);
    end if;
  end if;
end $$;

commit;
