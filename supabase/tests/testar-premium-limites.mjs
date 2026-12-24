// Limites do plano grátis: 2 pets e 5 documentos por conta, desligados por padrão.
// Rode com: node supabase/tests/testar-premium-limites.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const [ana, bia] = ['5d000000-0000-4000-8000-000000000001', '5d000000-0000-4000-8000-000000000002'];
const limites = (u) => db.query('select public.limites_meu_plano($1) r', [u]).then((r) => r.rows[0].r);
const pet = (u, nome) => db.query("insert into public.pets (tutor_id, nome, especie) values ($1, $2, 'cao') returning id", [u, nome]).then((r) => r.rows[0].id);
const documento = (u, p, n) => db.query("insert into public.documentos_saude (pet_id, tutor_id, tipo, titulo, arquivo_path) values ($1, $2, 'exame', $3, $4)", [p, u, 'Exame ' + n, `${u}/saude/${p}/${n}.jpg`]);
try {
  for (const u of [ana, bia]) await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, '{}')", [u, u.slice(-1) + '@example.test']);
  const config = (await db.query('select ativo, pets_gratis, documentos_gratis from public.plano_limites_config')).rows;
  assert.deepEqual(config, [{ ativo: false, pets_gratis: 2, documentos_gratis: 5 }]);

  // Desligado: nada muda para ninguém.
  await entrar(db, ana);
  const p1 = await pet(ana, 'Rex');
  const p2 = await pet(ana, 'Mel');
  for (let n = 1; n <= 4; n++) await documento(ana, n % 2 ? p1 : p2, n);
  let r = await limites(ana);
  assert.equal(r.documentos_limite, null);
  assert.equal(r.documentos_usados, 4);
  assert.equal(r.pode_cadastrar_pet, true);

  // Ligado: vale para a conta toda, somando os pets.
  await db.exec('reset role; update public.plano_limites_config set ativo = true');
  await entrar(db, ana);
  await documento(ana, p1, 5);
  await assert.rejects(documento(ana, p2, 6), /guarda até 5 documentos/);
  await assert.rejects(pet(ana, 'Terceiro'), /limite de pets/);
  r = await limites(ana);
  assert.deepEqual([r.pets_limite, r.documentos_limite, r.documentos_usados, r.pets_somente_leitura], [2, 5, 5, []]);
  assert.equal((await db.query('select count(*)::int n from public.documentos_saude')).rows[0].n, 5, 'os salvos continuam visíveis');
  // Apagar um abre espaço.
  await db.query("delete from public.documentos_saude where titulo = 'Exame 1'");
  await documento(ana, p1, 7);

  // Premium: sem limite. Ao voltar para o grátis nada é apagado.
  await db.exec(`reset role; update public.profiles set plano = 'premium' where id = '${ana}'`);
  await entrar(db, ana);
  for (let n = 8; n <= 10; n++) await documento(ana, p1, n);
  await pet(ana, 'Terceiro');
  assert.equal((await limites(ana)).documentos_limite, null);
  await db.exec(`reset role; update public.profiles set plano = 'gratis' where id = '${ana}'`);
  await entrar(db, ana);
  r = await limites(ana);
  assert.equal(r.documentos_usados, 8);
  assert.equal(r.pets_somente_leitura.length, 1);
  await assert.rejects(documento(ana, p1, 11), /guarda até 5 documentos/);

  // A conta de outra pessoa não conta nem aparece.
  await entrar(db, bia);
  await documento(bia, await pet(bia, 'Nina'), 1);
  assert.equal((await limites(bia)).documentos_usados, 1);
  await assert.rejects(limites(ana), /conta mudou/);
  await assert.rejects(db.query('update public.plano_limites_config set ativo = false'), /permission denied/);
  console.log('OK: desligado por padrão, 2 pets e 5 documentos por conta, Premium sem limite, volta ao grátis sem apagar e contas separadas.');
} finally {
  await db.close();
}
