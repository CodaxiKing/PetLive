// QR da coleira: a leitura e o envio de localização avisam o tutor (com push).
// Rode com: node supabase/tests/testar-qr-aviso-leitura.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const tutor = '4e000000-0000-4000-8000-000000000001';
const pet = '5e000000-0000-4000-8000-000000000001';
const codigo = 'codigo-teste-qr';
const avisos = async () => {
  await db.exec('reset role');
  return (await db.query(`select type, title, deep_link from public.notification_log where pet_id = '${pet}' order by sent_at, title`)).rows;
};
const leituras = async () => {
  await db.exec('reset role');
  return Number((await db.query(`select count(*) from public.qr_leituras where pet_id = '${pet}'`)).rows[0].count);
};

try {
  await db.exec(`insert into auth.users(id, raw_user_meta_data) values ('${tutor}', '{"name":"Ana"}');
    insert into public.profiles(id, nome) values ('${tutor}', 'Ana') on conflict do nothing;
    insert into public.pets(id, tutor_id, nome, especie) values ('${pet}', '${tutor}', 'Rex', 'cao');
    insert into public.pet_qr_settings(pet_id, code) values ('${pet}', '${codigo}');`);

  // Alguém sem conta abre a página do QR: o tutor recebe um aviso 'qr'.
  await entrar(db, null, 'anon');
  const { rows: [r1] } = await db.query('select public.qr_pet_publico($1) as r', [codigo]);
  assert.equal(r1.r.valido, true);
  assert.equal(r1.r.pet.nome, 'Rex');
  assert.deepEqual(await avisos(), [{ type: 'qr', title: 'Leram o QR da coleira do Rex', deep_link: `/pet/${pet}/achado` }]);

  // Recarregar logo em seguida conta a leitura, mas não repete o aviso.
  await entrar(db, null, 'anon');
  await db.query('select public.qr_pet_publico($1)', [codigo]);
  assert.equal((await avisos()).length, 1);
  assert.equal(await leituras(), 2);

  // O próprio tutor conferindo o QR não conta.
  await entrar(db, tutor);
  await db.query('select public.qr_pet_publico($1)', [codigo]);
  assert.equal(await leituras(), 2);

  // Depois de 30 minutos, avisa de novo.
  await db.exec(`update public.qr_leituras set criado_em = now() - interval '40 minutes'`);
  await entrar(db, null, 'anon');
  await db.query('select public.qr_pet_publico($1)', [codigo]);
  assert.equal((await avisos()).length, 2);

  // QR inválido não avisa nem grava.
  await entrar(db, null, 'anon');
  const { rows: [r2] } = await db.query('select public.qr_pet_publico($1) as r', ['nao-existe']);
  assert.equal(r2.r.valido, false);
  assert.equal(await leituras(), 3);

  // Envio de localização: o aviso agora é do tipo 'qr' (vai com push).
  await entrar(db, null, 'anon');
  const { rows: [r3] } = await db.query('select public.qr_enviar_localizacao($1, -22.9, -43.2, 10, $2) as r', [codigo, 'Está comigo na praça']);
  assert.equal(r3.r.enviado, true);
  const lista = await avisos();
  assert.ok(lista.some((a) => a.type === 'qr' && a.title === 'Acharam o Rex'));
  assert.ok(lista.every((a) => a.type === 'qr'));

  // Anônimo não lê as leituras; o tutor lê.
  await entrar(db, null, 'anon');
  await assert.rejects(db.query('select * from public.qr_leituras'), /permission denied/);
  await entrar(db, tutor);
  assert.equal((await db.query('select * from public.qr_leituras')).rows.length, 3);
  await assert.rejects(db.query(`select public.qr_destinos('${pet}')`), /permission denied/);

  // O artigo acompanha o sexo do pet: QR, localização, avistamento e dose.
  await db.exec('reset role');
  await db.exec(`delete from public.notification_log where pet_id = '${pet}';
    delete from public.qr_leituras where pet_id = '${pet}';
    update public.pets set nome = 'Nina', sexo = 'femea' where id = '${pet}';
    insert into public.lost_alerts(id, pet_id, tutor_id, lat, lng, raio_km, visto_em) values ('6e000000-0000-4000-8000-000000000001', '${pet}', '${tutor}', -22.9, -43.2, 2, now());
    insert into public.medications(id, pet_id, nome, dose, frequencia, horarios, inicio) values ('7e000000-0000-4000-8000-000000000001', '${pet}', 'Antibiótico', '1', '1x ao dia', '{08:00}', current_date);
    insert into public.medication_doses(medication_id, prevista_para) values ('7e000000-0000-4000-8000-000000000001', now());`);
  await entrar(db, null, 'anon');
  await db.query('select public.qr_pet_publico($1)', [codigo]);
  await db.query('select public.qr_enviar_localizacao($1, -22.9, -43.2)', [codigo]);
  await entrar(db, tutor);
  await db.query(`select public.perdido_avistar('6e000000-0000-4000-8000-000000000001', -22.9, -43.2)`);
  await db.exec('reset role');
  await db.exec(`update public.medication_doses set confirmada_em = now() where medication_id = '7e000000-0000-4000-8000-000000000001'`);
  const titulos = (await avisos()).map((a) => a.title);
  for (const t of ['Leram o QR da coleira da Nina', 'Acharam a Nina', 'Alguém viu a Nina', 'Antibiótico da Nina dado']) assert.ok(titulos.includes(t), `${t} não está em ${titulos.join(' | ')}`);

  console.log('Tudo certo: aviso de leitura do QR');
} finally {
  await db.close();
}
