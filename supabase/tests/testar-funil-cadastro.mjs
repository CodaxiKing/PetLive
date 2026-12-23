// Etapas do primeiro uso: quem não tem conta também soma, ninguém lê a tabela
// direto, só a equipe (com 2FA) vê o total e não há dado pessoal guardado.
// Rode com: node supabase/tests/testar-funil-cadastro.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const membro = '49000000-0000-4000-8000-000000000001';
const ana = '49000000-0000-4000-8000-000000000002';
const admin = () => db.exec('reset role');
const etapa = (nome) => db.query('select public.registrar_etapa_cadastro($1)', [nome]);
const funil = (dias = 30) => db.query('select public.admin_funil_cadastro($1) as r', [dias]).then((r) => r.rows[0].r);
async function equipe(papel, aal = 'aal2') {
  await admin();
  await db.query('delete from public.admin_members');
  await db.query('insert into public.admin_members(user_id, papel) values ($1, $2)', [membro, papel]);
  await db.query("select set_config('request.jwt.claim.aal', $1, false)", [aal]);
  await entrar(db, membro);
}
try {
  await db.exec(`create or replace function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('aal', current_setting('request.jwt.claim.aal', true))$$;
    insert into auth.users(id, raw_user_meta_data) values ('${membro}', '{"name":"Equipe"}'), ('${ana}', '{"name":"Ana"}');`);

  // Sem conta: soma, mas não lê a tabela nem o funil.
  await entrar(db, null, 'anon');
  for (const e of ['boas_vindas', 'boas_vindas', 'boas_vindas', 'cadastro_iniciado', 'cadastro_iniciado']) await etapa(e);
  for (const e of ['app_aberto', '', null]) await assert.rejects(etapa(e), /Etapa inválida/);
  await assert.rejects(db.query('select * from public.etapas_cadastro'), /permission denied/);
  await assert.rejects(db.query("insert into public.etapas_cadastro(etapa) values ('boas_vindas')"), /permission denied/);
  await assert.rejects(funil(), /permission denied/);

  await entrar(db, ana);
  await etapa('conta_pronta');
  await assert.rejects(db.query('select * from public.etapas_cadastro'), /permission denied/);
  await assert.rejects(funil(), /só para a equipe/);

  await equipe('marketing', 'aal1');
  await assert.rejects(funil(), /duas etapas/);
  await equipe('suporte');
  await assert.rejects(funil(), /função não permite/);

  // Fora do período não conta; o teto do dia segura abuso.
  await admin();
  await db.exec("insert into public.etapas_cadastro(dia, etapa, celulares) values (current_date - 60, 'boas_vindas', 50), (current_date - 5, 'pet_salvo', 100000)");
  await db.exec("update public.etapas_cadastro set celulares = 100000 where etapa = 'conta_pronta'");
  await etapa('conta_pronta');
  await equipe('leitura');
  assert.deepEqual(await funil(30), { dias: 30, etapas: { boas_vindas: 3, cadastro_iniciado: 2, conta_pronta: 100000, pet_salvo: 100000 } });
  assert.equal((await funil(90)).etapas.boas_vindas, 53);
  for (const dias of [0, 366, null]) await assert.rejects(funil(dias), /Período inválido/);

  // Só dia, etapa e contagem: nada que identifique alguém.
  await admin();
  const { rows } = await db.query("select column_name from information_schema.columns where table_schema = 'public' and table_name = 'etapas_cadastro' order by 1");
  assert.deepEqual(rows.map((r) => r.column_name), ['celulares', 'dia', 'etapa']);
  await db.exec('delete from public.etapas_cadastro');
  await equipe('leitura');
  assert.deepEqual(await funil(7), { dias: 7, etapas: {} });
  console.log('OK funil do cadastro');
} finally {
  await db.close();
}
