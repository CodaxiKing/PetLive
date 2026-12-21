// Unificação do diário de saúde (20270127000000_diario_unificar): o banco de
// produção recebeu o diário da branch de Premium; a migração o tira para o da
// main entrar, e se recusa quando já há registros.
// Rode com: node supabase/tests/testar-diario-unificar.mjs
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { entrar, montarBanco } from './banco-memoria.mjs';

const pasta = new URL('../migrations/', import.meta.url);
const ler = async (nome) => (await readFile(new URL(nome, pasta), 'utf8')).replace(/create extension[^;]*;/gi, '');
const tutor = '7d000000-0000-4000-8000-000000000001';
const pet = '7d000000-0000-4000-8000-000000000002';

// Banco como está em produção: até 20270126.
const db = await montarBanco({ ate: '20270127' });
const linhas = (sql) => db.query(sql).then((r) => r.rows);
try {
  await db.exec(`insert into auth.users(id, raw_user_meta_data) values ('${tutor}', '{"name":"Ana"}');
    insert into public.profiles(id, nome) values ('${tutor}', 'Ana') on conflict do nothing;
    insert into public.pets(id, tutor_id, nome, especie) values ('${pet}', '${tutor}', 'Rex', 'cao');
    insert into public.diario_saude(pet_id, data, humor, anotacao) values ('${pet}', current_date, 'alegre', 'teste');`);

  // Com registro: recusa e não muda nada.
  const unificar = await ler('20270127000000_diario_unificar.sql');
  await assert.rejects(db.exec(unificar), /diario_saude tem registros/);
  await db.exec('rollback');
  assert.equal((await linhas('select count(*)::int as n from public.diario_saude'))[0].n, 1);

  // Vazio: tira o diário da branch e a versão da main entra.
  await db.exec('delete from public.diario_saude');
  await db.exec(unificar);
  await db.exec(unificar); // idempotente
  for (const f of (await readdir(pasta)).filter((n) => n.endsWith('.sql') && n > '20270127000000_diario_unificar.sql').sort()) {
    try { await db.exec(await ler(f)); } catch (e) { throw new Error(`${f}: ${e.message}`); }
  }
  const colunas = (await linhas(`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'diario_saude'`)).map((c) => c.column_name);
  assert.ok(colunas.includes('observacao') && colunas.includes('sintomas') && !colunas.includes('anotacao'));
  assert.equal((await linhas(`select to_regclass('public.diario_sintomas') as t`))[0].t, null);
  assert.equal((await linhas(`select to_regprocedure('public.exportar_meus_dados_sem_diario()') as f`))[0].f, null);
  assert.equal((await linhas(`select to_regprocedure('public.diario_salvar(uuid,date,jsonb,text,jsonb)') as f`))[0].f, null);

  // O diário da main grava e entra na exportação LGPD.
  await entrar(db, tutor);
  await db.exec(`insert into public.diario_saude(pet_id, humor, observacao) values ('${pet}', 'feliz', 'comeu bem')`);
  const exportado = (await linhas('select public.exportar_meus_dados() as j'))[0].j;
  assert.equal(exportado.saude_ampliada.diario_saude.length, 1);
  assert.equal(exportado.saude_ampliada.diario_saude[0].humor, 'feliz');

  console.log('Tudo certo: unificação do diário de saúde');
} finally {
  await db.close();
}
