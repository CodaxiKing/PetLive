// LGPD: apagar a conta de um admin que moderou eventos não pode travar a
// exclusão (event_moderation_actions.admin_id). O histórico fica, sem autor.
// Também confere que nenhuma chave estrangeira para auth.users, profiles ou
// pets impede apagar o usuário.
// Rode com: node supabase/tests/testar-lgpd-moderacao.mjs
import assert from 'node:assert/strict';
import { montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const admin = '4b000000-0000-4000-8000-000000000001';
const linhas = (sql, args = []) => db.query(sql, args).then((r) => r.rows);

try {
  const travas = await linhas(`
    select c.conrelid::regclass::text || '.' || a.attname as coluna
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.contype = 'f' and c.confrelid in ('auth.users'::regclass, 'public.profiles'::regclass, 'public.pets'::regclass)
      and c.confdeltype not in ('c', 'n', 'd')`);
  assert.deepEqual(travas, [], `Chaves que impedem apagar a conta: ${travas.map((t) => t.coluna).join(', ')}`);

  await db.exec(`insert into auth.users(id, raw_user_meta_data) values ('${admin}', '{"name":"Admin"}');
    insert into public.profiles(id, nome) values ('${admin}', 'Admin') on conflict do nothing;
    insert into public.events(id, titulo, tipo, descricao, inicio_em, fim_em, local_nome, lat, lng, status)
      values ('6b000000-0000-4000-8000-000000000001', 'Feira de adoção', 'adocao', 'Feira de adoção no parque',
        now() + interval '1 day', now() + interval '1 day 3 hours', 'Parque', -22.9, -43.2, 'publicado');
    insert into public.event_moderation_actions(event_id, admin_id, acao) values ('6b000000-0000-4000-8000-000000000001', '${admin}', 'publicado');`);

  // A exclusão (o que lgpd_exclusao_concluir faz no fim) passa.
  await db.exec(`delete from auth.users where id = '${admin}'`);
  const historico = await linhas('select acao, admin_id from public.event_moderation_actions');
  assert.deepEqual(historico, [{ acao: 'publicado', admin_id: null }]);

  console.log('Tudo certo: exclusão LGPD de admin que moderou eventos');
} finally {
  await db.close();
}
