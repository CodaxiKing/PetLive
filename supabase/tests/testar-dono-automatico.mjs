// Produção tinha consentimentos e sugestoes_lugar sem o dono automático: o app
// não envia o dono e o registro era recusado. Reproduz e confere a correção.
// Rode com: node supabase/tests/testar-dono-automatico.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { entrar, montarBanco } from './banco-memoria.mjs';

const tutor = '4e000000-0000-4000-8000-000000000001', outro = '4e000000-0000-4000-8000-000000000002';
const ACEITE = "insert into public.consentimentos(tipo, aceito, versao, origem) values ('termos_uso', true, '1.0', 'app')";
const LUGAR = "insert into public.sugestoes_lugar(nome, categoria, aceita, lat, lng) values ('Praça do Teste', 'parque', 'caes', -23.5, -46.6)";
try {
  const db = await montarBanco({ ate: '20270210000000' });
  await db.query("insert into auth.users(id, email) values ($1, 'a@example.com'), ($2, 'b@example.com')", [tutor, outro]);
  await db.exec('alter table public.consentimentos alter column tutor_id drop default; alter table public.sugestoes_lugar alter column user_id drop default;');

  await entrar(db, tutor);
  await assert.rejects(db.query(ACEITE), /row-level security|null value/, 'era o defeito: aceitar os termos falhava');
  await assert.rejects(db.query(LUGAR), /row-level security|null value/, 'era o defeito: indicar lugar falhava');
  await db.exec('reset role');

  await db.exec(await readFile(new URL('../migrations/20270210000000_dono_automatico_consentimentos.sql', import.meta.url), 'utf8'));
  await entrar(db, tutor);
  await db.query(ACEITE);
  await db.query(LUGAR);
  assert.equal((await db.query('select tutor_id from public.consentimentos')).rows[0].tutor_id, tutor);
  assert.equal((await db.query('select user_id from public.sugestoes_lugar')).rows[0].user_id, tutor);
  await assert.rejects(db.query("insert into public.consentimentos(tutor_id, tipo, aceito, versao) values ($1, 'termos_uso', true, '1.0')", [outro]), /row-level security/);
  console.log('dono automático: ok');
  process.exit(0);
} catch (e) {
  console.error(e);
  process.exit(1);
}
