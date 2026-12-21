// Alimentação: dieta definida pelo veterinário (meta calórica, dieta
// terapêutica, alimentação natural) e calorias do alimento.
// Rode com: node supabase/tests/testar-dietas-pet.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const tutor = '4d000000-0000-4000-8000-000000000001';
const outro = '4d000000-0000-4000-8000-000000000002';
const pet = '5d000000-0000-4000-8000-000000000001';
const lista = () => db.query('select abordagem, kcal_dia, ativo, encerrada_em is not null as encerrada from public.dietas_pet order by criado_em').then((r) => r.rows);

try {
  await db.exec(`insert into auth.users(id, raw_user_meta_data) values ('${tutor}', '{"name":"Ana"}'), ('${outro}', '{"name":"Bia"}');
    insert into public.profiles(id, nome) values ('${tutor}', 'Ana'), ('${outro}', 'Bia') on conflict do nothing;
    insert into public.pets(id, tutor_id, nome, especie) values ('${pet}', '${tutor}', 'Rex', 'cao');`);

  await entrar(db, tutor);
  // Precisa de alguma meta: só "ração" sem nada não vale.
  await assert.rejects(db.query(`insert into public.dietas_pet(pet_id, profissional) values ('${pet}', 'Dra. Ana')`), /dietas_pet_tem_meta/);
  await assert.rejects(db.query(`insert into public.dietas_pet(pet_id, profissional, kcal_dia) values ('${pet}', 'Dra. Ana', 5)`), /check/);
  const { rows: [d1] } = await db.query(`insert into public.dietas_pet(pet_id, profissional, kcal_dia, dieta_terapeutica) values ('${pet}', 'Dra. Ana', 600, 'Renal') returning id`);
  // Uma em vigor por pet.
  await assert.rejects(db.query(`insert into public.dietas_pet(pet_id, profissional, abordagem) values ('${pet}', 'Dra. Ana', 'natural')`), /duplicate key|unique/);

  // Encerrar grava a data e trava a dieta.
  await db.query(`update public.dietas_pet set ativo = false where id = $1`, [d1.id]);
  await assert.rejects(db.query(`update public.dietas_pet set kcal_dia = 700 where id = $1`, [d1.id]), /já foi encerrada/);
  await db.query(`insert into public.dietas_pet(pet_id, profissional, abordagem, orientacoes) values ('${pet}', 'Nutri Caio', 'natural', 'Frango, abóbora e arroz')`);
  assert.deepEqual(await lista(), [
    { abordagem: 'racao', kcal_dia: 600, ativo: false, encerrada: true },
    { abordagem: 'natural', kcal_dia: null, ativo: true, encerrada: false },
  ]);

  // Calorias no alimento.
  await db.query(`insert into public.alimentos_pet(pet_id, nome, tipo, kcal_por_100g, kcal_por_unidade) values ('${pet}', 'Ração', 'racao_seca', 365.5, null)`);
  await assert.rejects(db.query(`insert into public.alimentos_pet(pet_id, nome, tipo, kcal_por_100g) values ('${pet}', 'Errada', 'racao_seca', 5000)`), /check/);

  // Quem não cuida do pet não vê nem cria.
  await entrar(db, outro);
  assert.equal((await lista()).length, 0);
  await assert.rejects(db.query(`insert into public.dietas_pet(pet_id, profissional, kcal_dia) values ('${pet}', 'X', 500)`), /row-level security/);

  // Exportação LGPD leva as dietas.
  await entrar(db, tutor);
  const { rows: [exp] } = await db.query('select public.exportar_meus_dados() as d');
  assert.equal(exp.d.dietas_pet.length, 2);

  console.log('Tudo certo: dietas do pet');
} finally {
  await db.close();
}
