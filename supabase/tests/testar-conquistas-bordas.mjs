// Conquistas e bordas do pet: a conquista é permanente, a borda só entra se
// for livre, conquistada pelo pet ou do Premium do titular, e o fim do
// Premium tira as bordas que só ele liberava.
// Rode com: node supabase/tests/testar-conquistas-bordas.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const tutor = '48000000-0000-4000-8000-000000000001', outro = '48000000-0000-4000-8000-000000000002';
const pet = '78000000-0000-4000-8000-000000000001';
const um = (sql, args = []) => db.query(sql, args).then((r) => r.rows[0]?.r);
const conferir = () => um('select public.conferir_conquistas($1) as r', [pet]);
const borda = (b) => db.query('update public.pets set borda = $2 where id = $1', [pet, b]);
const bordaAtual = () => um('select borda as r from public.pets where id = $1', [pet]);
// Dono do banco: prepara os dados sem passar pelas permissões do app.
const admin = () => db.exec('reset role');
try {
  await db.exec(`insert into auth.users(id, raw_user_meta_data) values ('${tutor}', '{"name":"Ana"}'), ('${outro}', '{"name":"Bia"}');
    insert into public.profiles(id, nome) values ('${tutor}', 'Ana'), ('${outro}', 'Bia') on conflict do nothing;
    insert into public.pets(id, tutor_id, nome, especie, borda) values ('${pet}', '${tutor}', 'Rex', 'cao', 'festa');`);
  assert.equal(await bordaAtual(), 'nenhuma', 'pet novo começa sem borda, mesmo pedindo outra');

  await entrar(db, outro);
  await assert.rejects(conferir(), /não encontrado/);

  await entrar(db, tutor);
  let r = await conferir();
  assert.deepEqual(r.conquistas, []);
  assert.equal(r.premium, false);

  await borda('ceu');
  assert.equal(await bordaAtual(), 'ceu', 'borda livre entra no plano grátis');
  await assert.rejects(borda('saude'), /não foi liberada/);
  await assert.rejects(borda('festa'), /não foi liberada/);

  // Primeira vacina: conquista nova, que libera a borda Saúde.
  await admin();
  await db.query("insert into public.vaccinations(pet_id, nome, aplicada_em) values ($1, 'V10', current_date)", [pet]);
  await entrar(db, tutor);
  r = await conferir();
  assert.deepEqual(r.novas, ['primeira_vacina']);
  assert.deepEqual(r.conquistas.map((c) => c.codigo), ['primeira_vacina']);
  await borda('saude');
  assert.equal(await bordaAtual(), 'saude');

  // A conquista fica, mesmo sem a vacina; e não volta a ser "nova".
  await admin();
  await db.query('delete from public.vaccinations where pet_id = $1', [pet]);
  await entrar(db, tutor);
  r = await conferir();
  assert.deepEqual(r.novas, []);
  assert.deepEqual(r.conquistas.map((c) => c.codigo), ['primeira_vacina']);

  // 30 doses confirmadas.
  await admin();
  await db.query(`with m as (insert into public.medications(pet_id, nome, dose, frequencia, inicio) values ($1, 'Remédio', '1', '1x', current_date) returning id)
    insert into public.medication_doses(medication_id, prevista_para, confirmada_em) select m.id, now() - (n || ' hours')::interval, now() from m, generate_series(1, 30) n`, [pet]);
  await entrar(db, tutor);
  assert.deepEqual((await conferir()).novas, ['doses_30']);

  // Premium abre a coleção; ao acabar, só a borda do Premium sai.
  await admin();
  await db.query("update public.profiles set plano = 'premium' where id = $1", [tutor]);
  await entrar(db, tutor);
  assert.equal((await conferir()).premium, true);
  await borda('festa');
  assert.equal(await bordaAtual(), 'festa');
  await admin();
  await db.query("update public.profiles set plano = 'gratis' where id = $1", [tutor]);
  assert.equal(await bordaAtual(), 'nenhuma', 'fim do Premium tira a borda do Premium');

  await entrar(db, tutor);
  await borda('cuidadoso');
  await admin();
  await db.query("update public.profiles set plano = 'premium' where id = $1", [tutor]);
  await db.query("update public.profiles set plano = 'gratis' where id = $1", [tutor]);
  assert.equal(await bordaAtual(), 'cuidadoso', 'borda conquistada fica depois do Premium');

  // Quem não é da família não muda a borda.
  await entrar(db, outro);
  await borda('ceu');
  await admin();
  assert.equal(await bordaAtual(), 'cuidadoso');

  console.log('OK conquistas e bordas');
} finally {
  await db.close();
}
