-- LGPD: a exclusão da conta de um admin que moderou eventos falhava.
-- event_moderation_actions.admin_id apontava para auth.users sem "on delete":
-- o worker (lgpd_exclusao_concluir) não conseguia apagar o usuário e tentava
-- de novo para sempre. O histórico de moderação continua, sem o autor.
begin;

alter table public.event_moderation_actions alter column admin_id drop not null;
alter table public.event_moderation_actions drop constraint if exists event_moderation_actions_admin_id_fkey;
alter table public.event_moderation_actions add constraint event_moderation_actions_admin_id_fkey
  foreign key (admin_id) references auth.users(id) on delete set null;
comment on column public.event_moderation_actions.admin_id is 'Admin que moderou; null depois que a conta dele foi excluída (LGPD).';

commit;
