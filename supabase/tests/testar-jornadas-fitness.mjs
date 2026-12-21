// Jornadas, escore corporal, atividades, meta, diário de comportamento e ambiente no diário.
// Rode com: node supabase/tests/testar-jornadas-fitness.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const tutor = '4a100000-0000-4000-8000-000000000001';
const outro = '4a100000-0000-4000-8000-000000000002';
const pet = '5a100000-0000-4000-8000-000000000001';

try {
  await db.exec(`insert into auth.users(id, raw_user_meta_data) values ('${tutor}', '{"name":"Ana"}'), ('${outro}', '{"name":"Bia"}');
    insert into public.profiles(id, nome) values ('${tutor}', 'Ana'), ('${outro}', 'Bia') on conflict do nothing;
    insert into public.pets(id, tutor_id, nome, especie) values ('${pet}', '${tutor}', 'Rex', 'cao');`);

  await entrar(db, tutor);
  // Jornada: uma ativa por tipo, etapas sem repetição, encerrar grava a data.
  const { rows: [j] } = await db.query(`insert into public.jornadas_pet(pet_id, tipo, inicio, feitos) values ('${pet}', 'filhote', '2026-12-01', '{peso-1,consulta-inicial,peso-1}') returning id, feitos`);
  assert.deepEqual(j.feitos, ['consulta-inicial', 'peso-1']);
  await assert.rejects(db.query(`insert into public.jornadas_pet(pet_id, tipo, inicio) values ('${pet}', 'filhote', '2026-12-02')`), /duplicate key|unique/);
  await db.query(`insert into public.jornadas_pet(pet_id, tipo, inicio) values ('${pet}', 'pos_operatorio', '2026-12-10')`);
  const { rows: [enc] } = await db.query(`update public.jornadas_pet set status = 'concluida', tipo = 'adulto' where id = $1 returning tipo, encerrada_em is not null as encerrada`, [j.id]);
  assert.deepEqual(enc, { tipo: 'filhote', encerrada: true });
  await db.query(`insert into public.jornadas_pet(pet_id, tipo, inicio) values ('${pet}', 'filhote', '2026-12-15')`);

  // Escore, atividade e meta.
  await db.query(`insert into public.escore_corporal(pet_id, dia, escore) values ('${pet}', '2026-12-20', 6)`);
  await assert.rejects(db.query(`insert into public.escore_corporal(pet_id, dia, escore) values ('${pet}', '2026-12-20', 10)`), /check/);
  await db.query(`insert into public.atividades_pet(pet_id, dia, tipo, minutos, intensidade) values ('${pet}', '2026-12-20', 'brincadeira', 20, 'leve')`);
  await assert.rejects(db.query(`insert into public.atividades_pet(pet_id, dia, tipo, minutos) values ('${pet}', '2026-12-20', 'voo', 20)`), /check/);
  await db.query(`insert into public.metas_atividade(pet_id, minutos_dia, intensidade_max, limitacoes, definida_por) values ('${pet}', 40, 'moderada', 'Sem saltos', 'Dra. Ana')`);
  await db.query(`insert into public.metas_atividade(pet_id, minutos_dia) values ('${pet}', 50) on conflict (pet_id) do update set minutos_dia = excluded.minutos_dia`);
  assert.equal((await db.query(`select minutos_dia from public.metas_atividade`)).rows[0].minutos_dia, 50);

  // Comportamento.
  await db.query(`insert into public.diario_comportamento(pet_id, dia, tipo, assunto, resultado) values ('${pet}', '2026-12-20', 'treino', 'senta', 'bom')`);
  await assert.rejects(db.query(`insert into public.diario_comportamento(pet_id, dia, tipo, assunto) values ('${pet}', '2026-12-20', 'treino', '  ')`), /check/);

  // Ambiente no diário de saúde.
  await db.query(`insert into public.diario_saude(pet_id, data, temperatura, umidade, desencadeadores) values ('${pet}', '2026-12-20', 31.5, 80, '{calor,fogos}')`);
  await assert.rejects(db.query(`update public.diario_saude set umidade = 120 where pet_id = '${pet}'`), /check/);

  // Quem não cuida do pet não vê.
  await entrar(db, outro);
  for (const t of ['jornadas_pet', 'escore_corporal', 'atividades_pet', 'metas_atividade', 'diario_comportamento']) {
    assert.equal((await db.query(`select 1 from public.${t}`)).rows.length, 0, t);
  }
  await assert.rejects(db.query(`insert into public.escore_corporal(pet_id, dia, escore) values ('${pet}', '2026-12-20', 5)`), /row-level security/);

  // Exportação LGPD.
  await entrar(db, tutor);
  const { rows: [exp] } = await db.query('select public.exportar_meus_dados() as d');
  assert.equal(exp.d.jornadas_pet.length, 3);
  assert.equal(exp.d.escore_corporal.length, 1);
  assert.equal(exp.d.diario_comportamento.length, 1);
  assert.ok(Array.isArray(exp.d.dietas_pet));

  console.log('Tudo certo: jornadas, fitness e comportamento');
} finally {
  await db.close();
}
