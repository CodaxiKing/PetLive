// Produção barrava aprovar e recusar indicações: a regra de status estava no
// masculino. Reproduz pelo caminho do painel e confere a correção.
// Rode com: node supabase/tests/testar-status-sugestoes.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { entrar, montarBanco } from './banco-memoria.mjs';

const tutor = '4f000000-0000-4000-8000-000000000001', equipe = '4f000000-0000-4000-8000-000000000002';
const moderar = (db, id, aprovar) => db.query('select public.admin_moderar_indicacao($1, $2, $3)', [id, aprovar, aprovar ? null : 'Endereço errado']);
try {
  const db = await montarBanco({ ate: '20270211000000' });
  await db.exec(`create or replace function auth.jwt() returns jsonb language sql stable as $$select '{"aal":"aal2"}'::jsonb$$;`); // duas etapas da equipe
  await db.query("insert into auth.users(id, email) values ($1, 'a@example.com'), ($2, 'b@example.com')", [tutor, equipe]);
  await db.query("insert into public.admin_members(user_id, papel) values ($1, 'moderacao')", [equipe]);
  await db.exec(`alter table public.sugestoes_lugar drop constraint sugestoes_lugar_status_check;
    alter table public.sugestoes_lugar add constraint sugestoes_lugar_status_check check (status in ('em_analise', 'aprovado', 'recusado'));`);

  await entrar(db, tutor);
  const ids = [];
  for (const nome of ['Praça Um', 'Praça Dois'])
    ids.push((await db.query("insert into public.sugestoes_lugar(nome, categoria, aceita, lat, lng) values ($1, 'parque', 'caes', -23.5, -46.6) returning id", [nome])).rows[0].id);

  await entrar(db, equipe);
  await assert.rejects(moderar(db, ids[0], true), /status_check/, 'era o defeito: aprovar falhava');
  await assert.rejects(moderar(db, ids[1], false), /status_check/, 'era o defeito: recusar falhava');
  await db.exec('reset role');

  await db.exec(await readFile(new URL('../migrations/20270211000000_status_sugestoes_lugar.sql', import.meta.url), 'utf8'));
  await entrar(db, equipe);
  await moderar(db, ids[0], true);
  await moderar(db, ids[1], false);

  await entrar(db, tutor);
  const linhas = (await db.query('select nome, status, place_id is not null as no_mapa, motivo_recusa from public.sugestoes_lugar order by nome desc')).rows;
  assert.deepEqual(linhas, [
    { nome: 'Praça Um', status: 'aprovada', no_mapa: true, motivo_recusa: null },
    { nome: 'Praça Dois', status: 'recusada', no_mapa: false, motivo_recusa: 'Endereço errado' },
  ]);
  await assert.rejects(moderar(db, ids[0], true), /equipe/, 'tutor não modera');
  console.log('status das indicações: ok');
  process.exit(0);
} catch (e) {
  console.error(e);
  process.exit(1);
}
