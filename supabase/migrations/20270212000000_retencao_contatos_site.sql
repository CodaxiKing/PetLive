-- PetLive: a política de privacidade promete apagar as mensagens do site
-- (contato e interesse de lojistas) em até 12 meses. Até aqui dependia de
-- alguém lembrar. As notas e respostas do chamado saem junto, em cascata.
-- Apaga um dia antes de completar 12 meses: o job é diário e o prazo é o teto.
do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.unschedule('petlive-contatos-site-retencao') where exists (select 1 from cron.job where jobname = 'petlive-contatos-site-retencao');
    perform cron.schedule('petlive-contatos-site-retencao', '55 6 * * *',
      $job$ delete from public.site_contacts where criado_em < now() - interval '12 months' + interval '1 day' $job$);
  end if;
end $$;
