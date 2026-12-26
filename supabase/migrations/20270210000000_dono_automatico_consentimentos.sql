-- Em produção estas tabelas nasceram de uma versão reduzida, sem o dono
-- preenchido pela sessão. O app não envia o dono, então aceitar os termos
-- ("Não foi possível registrar") e indicar um lugar falhavam para todos.
-- Onde o padrão já existe, nada muda. As regras por linha continuam.
begin;
alter table public.consentimentos alter column tutor_id set default auth.uid();
alter table public.sugestoes_lugar alter column user_id set default auth.uid();
commit;
