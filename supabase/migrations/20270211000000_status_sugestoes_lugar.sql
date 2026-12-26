-- Em produção a regra de status ficou no masculino ('aprovado', 'recusado'),
-- mas o app, o painel e as funções usam 'aprovada' e 'recusada': aprovar ou
-- recusar uma indicação de lugar era sempre barrado.
begin;
alter table public.sugestoes_lugar drop constraint if exists sugestoes_lugar_status_check;
update public.sugestoes_lugar set status = case status when 'aprovado' then 'aprovada' else 'recusada' end
 where status in ('aprovado', 'recusado');
alter table public.sugestoes_lugar add constraint sugestoes_lugar_status_check
  check (status in ('em_analise', 'aprovada', 'recusada'));
commit;
