-- O app lê e grava os consentimentos do próprio tutor, mas uma migração do
-- painel (20261031030000) tirou esse acesso da tabela. Sem ele, a consulta de
-- termos falhava e a conta nova parava num Início vazio, sem cadastrar o pet.
-- As regras por linha (só o próprio tutor, sem alterar nem apagar) continuam.
begin;
grant select, insert on public.consentimentos to authenticated;

-- Quem marca a caixa ao criar a conta já aceitou os termos e a política: o
-- aceite entra também em consentimentos, para o app não perguntar de novo.
create or replace function public.aceite_vira_consentimento()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.consentimentos (tutor_id, tipo, versao, aceito, registrado_em)
  select new.user_id, t.tipo, new.versao, true, new.aceito_em
    from (values ('termos_uso'), ('politica_privacidade')) as t(tipo)
   where not exists (select 1 from public.consentimentos c where c.tutor_id = new.user_id and c.tipo = t.tipo);
  return new;
end;
$$;
revoke all on function public.aceite_vira_consentimento() from public, anon, authenticated;

drop trigger if exists aceites_termos_consentimento on public.aceites_termos;
create trigger aceites_termos_consentimento after insert on public.aceites_termos
  for each row when (new.termos_vigentes = 'termos_de_uso')
  execute function public.aceite_vira_consentimento();

-- Contas que já existem: vale o primeiro aceite registrado no cadastro.
insert into public.consentimentos (tutor_id, tipo, versao, aceito, registrado_em)
select distinct on (a.user_id, t.tipo) a.user_id, t.tipo, a.versao, true, a.aceito_em
  from public.aceites_termos a
  join public.profiles p on p.id = a.user_id
 cross join (values ('termos_uso'), ('politica_privacidade')) as t(tipo)
 where a.termos_vigentes = 'termos_de_uso'
   and not exists (select 1 from public.consentimentos c where c.tutor_id = a.user_id and c.tipo = t.tipo)
 order by a.user_id, t.tipo, a.aceito_em;
commit;
