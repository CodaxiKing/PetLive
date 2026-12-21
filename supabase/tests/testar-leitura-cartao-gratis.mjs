// Leitura do cartão de vacina: o plano grátis tem uma leitura por conta,
// falha não conta, e o Premium segue com o limite do mês.
// Rode com: node supabase/tests/testar-leitura-cartao-gratis.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const tutor = '49000000-0000-4000-8000-000000000001', outro = '49000000-0000-4000-8000-000000000002';
const pet = '79000000-0000-4000-8000-000000000001';
const um = (sql, args = []) => db.query(sql, args).then((r) => r.rows[0]?.r);
const reservar = () => um('select public.cartao_leitura_reservar($1) as r', [pet]);
const concluir = (id, ok) => db.query('select public.cartao_leitura_concluir($1, $2, 3)', [id, ok]);
const restantes = () => um('select public.cartao_leituras_restantes() as r');
try {
  await db.exec(`insert into auth.users(id, raw_user_meta_data) values ('${tutor}', '{"name":"Ana"}'), ('${outro}', '{"name":"Bia"}');
    insert into public.profiles(id, nome) values ('${tutor}', 'Ana'), ('${outro}', 'Bia') on conflict do nothing;
    insert into public.pets(id, tutor_id, nome, especie) values ('${pet}', '${tutor}', 'Rex', 'cao');`);

  await entrar(db, outro);
  await assert.rejects(reservar(), /não está disponível/);

  await entrar(db, tutor);
  assert.equal(await restantes(), 1, 'plano grátis começa com uma leitura');

  // Falha devolve a leitura grátis.
  let r = await reservar();
  assert.equal(r.gratis, true);
  assert.equal(r.restantes, 0);
  await concluir(r.id, false);
  assert.equal(await restantes(), 1);

  r = await reservar();
  await concluir(r.id, true);
  assert.equal(await restantes(), 0);
  await assert.rejects(reservar(), /leitura grátis/);

  // No Premium vale o limite do mês, e a leitura grátis já usada conta nele.
  await db.exec('reset role');
  await db.query("update public.profiles set plano = 'premium' where id = $1", [tutor]);
  await entrar(db, tutor);
  assert.equal(await restantes(), 9);
  r = await reservar();
  assert.equal(r.gratis, false);
  assert.equal(r.restantes, 8);

  console.log('OK leitura grátis do cartão');
} finally {
  await db.close();
}
