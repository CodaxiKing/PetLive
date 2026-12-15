// Guarda compartilhada: ver, registrar e administrar, responsável por cuidado
// e para quem vai o aviso do lembrete.
// Rode com: node supabase/tests/testar-guarda-permissoes.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const id = (n) => `5${n}000000-0000-4000-8000-000000000001`;
const [tito, vera, rita, alda, zeca] = [1, 2, 3, 4, 5].map(id);
const rex = id(6), mia = id(7), remedio = id(8), dose = id(9);
const linha = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const total = async (sql) => Number((await linha(`select count(*) n from ${sql}`)).n);
const servidor = () => entrar(db, null, 'postgres');
const recusa = (sql, trecho) => assert.rejects(() => db.query(sql), (e) => e.message.includes(trecho) || assert.fail(`${sql}\n-> ${e.message}`));
const SO_VER = 'só para ver', DE_OUTRO = 'Só quem registrou', FICHA = 'mudar a ficha';

try {
  await db.exec(`insert into auth.users(id, email, raw_user_meta_data) values
      ('${tito}', 'tito@example.invalid', '{"nome":"Tito"}'), ('${vera}', 'vera@example.invalid', '{"nome":"Vera"}'),
      ('${rita}', 'rita@example.invalid', '{"nome":"Rita"}'), ('${alda}', 'alda@example.invalid', '{"nome":"Alda"}'),
      ('${zeca}', 'zeca@example.invalid', '{"nome":"Zeca"}');
    update public.profiles set plano = 'premium' where id = '${tito}';
    update public.profiles p set nome = u.raw_user_meta_data->>'nome', email = u.email from auth.users u where u.id = p.id;
    insert into public.pets(id, tutor_id, nome, especie) values ('${rex}', '${tito}', 'Rex', 'cao'), ('${mia}', '${tito}', 'Mia', 'gato');`);

  // No Supabase estas tabelas já nascem com o acesso do usuário logado (quem decide é a RLS).
  await db.exec('grant select, insert, update, delete on public.pets, public.vaccinations, public.weights, public.medications, public.medication_doses, public.reminders to authenticated');

  // Convite com permissão; sem informar (app antigo), vale administrar.
  const convidar = async (email, permissao) => {
    await entrar(db, tito);
    const args = permissao ? `, p_permissao => '${permissao}'` : '';
    return (await linha(`select public.guarda_convidar(p_pet_ids => array['${rex}']::uuid[], p_email => '${email}'${args}) c`)).c.id;
  };
  await entrar(db, tito);
  await recusa(`select public.guarda_convidar(array['${rex}']::uuid[], 'x@example.invalid', 'dono')`, 'o que a pessoa pode fazer');
  for (const [quem, email, permissao, esperada] of [
    [vera, 'vera@example.invalid', 'ver', 'ver'], [rita, 'rita@example.invalid', 'registrar', 'registrar'], [alda, 'alda@example.invalid', null, 'administrar']]) {
    const convite = await convidar(email, permissao);
    await entrar(db, quem);
    assert.equal((await linha(`select public.guarda_convite('${convite}') c`)).c.permissao, esperada);
    await db.query(`select public.guarda_responder('${convite}', true)`);
    assert.equal((await linha(`select permissao from public.pet_members where user_id = '${quem}'`)).permissao, esperada);
  }
  await entrar(db, tito);
  const painel = (await linha('select public.guarda_painel() p')).p;
  assert.deepEqual(Object.fromEntries(painel.pessoas.map((p) => [p.nome, p.permissoes[rex]])), { Vera: 'ver', Rita: 'registrar', Alda: 'administrar' });

  // O titular registra; cada pessoa tenta mudar.
  await db.exec(`insert into public.vaccinations(pet_id, nome, aplicada_em) values ('${rex}', 'V10', current_date);
    insert into public.medications(id, pet_id, nome, dose, frequencia, horarios, inicio, estoque_atual, qtd_por_dose)
      values ('${remedio}', '${rex}', 'Antibiótico', '1 comprimido', '2x ao dia', '{08:00}', current_date, 10, 1);
    insert into public.medication_doses(id, medication_id, prevista_para) values ('${dose}', '${remedio}', now());
    insert into public.reminders(tutor_id, pet_id, tipo, titulo, proxima_em, repetir) values
      ('${tito}', '${rex}', 'banho_tosa', 'Banho', now() + interval '1 hour', 'semanal'),
      ('${tito}', '${rex}', 'outro', 'Unhas', now() + interval '1 hour', 'mensal');`);

  // Vera só vê.
  await entrar(db, vera);
  assert.equal(await total('public.vaccinations'), 1);
  await recusa(`insert into public.vaccinations(pet_id, nome, aplicada_em) values ('${rex}', 'Raiva', current_date)`, SO_VER);
  await recusa(`update public.vaccinations set nome = 'x'`, SO_VER);
  await recusa('delete from public.vaccinations', SO_VER);
  await recusa(`update public.pets set peso_atual = 9 where id = '${rex}'`, SO_VER);
  await recusa(`update public.medication_doses set confirmada_em = now() where id = '${dose}'`, SO_VER);
  await recusa(`select public.concluir_cuidado(id, proxima_em, proxima_em + interval '7 days') from public.reminders where titulo = 'Banho'`, SO_VER);
  await recusa(`insert into public.diario_saude(pet_id, data, humor) values ('${rex}', current_date, 'feliz')`, SO_VER);
  // A tela dela cria as doses previstas do dia: não grava e não dá erro.
  await db.query(`insert into public.medication_doses(medication_id, prevista_para) values ('${remedio}', now() + interval '1 day') on conflict do nothing`);
  assert.equal(await total('public.medication_doses'), 1);

  // Rita registra, conclui e muda só o que é dela.
  await entrar(db, rita);
  await db.exec(`insert into public.vaccinations(pet_id, nome, aplicada_em) values ('${rex}', 'Raiva', current_date);
    update public.vaccinations set nome = 'Antirrábica' where nome = 'Raiva';
    update public.pets set peso_atual = 9 where id = '${rex}';`);
  await recusa(`update public.vaccinations set nome = 'x' where nome = 'V10'`, DE_OUTRO);
  await recusa(`delete from public.vaccinations where nome = 'V10'`, DE_OUTRO);
  await db.query(`delete from public.vaccinations where nome = 'Antirrábica'`);
  assert.equal(await total('public.vaccinations'), 1);
  await recusa(`update public.pets set nome = 'Outro', peso_atual = 8 where id = '${rex}'`, FICHA);
  await db.query(`update public.medication_doses set confirmada_em = now() where id = '${dose}'`);
  assert.equal(Number((await linha('select estoque_atual e from public.medications')).e), 9, 'a dose dada baixa o estoque do remédio de outra pessoa');
  await recusa(`update public.medications set nome = 'x'`, DE_OUTRO);
  await recusa('delete from public.medications', DE_OUTRO);
  await db.query(`select public.concluir_cuidado(id, proxima_em, proxima_em + interval '7 days') from public.reminders where titulo = 'Banho'`);
  assert.equal(await total(`public.cuidados_feitos where feito_por = '${rita}'`), 1);
  await recusa(`update public.reminders set titulo = 'x' where titulo = 'Banho'`, DE_OUTRO);
  await db.query(`insert into public.diario_saude(pet_id, data, humor) values ('${rex}', current_date, 'feliz')`);
  // Apagar o que é dela leva junto, em cascata, o que os outros registraram nele.
  await db.exec(`insert into public.medications(pet_id, nome, dose, frequencia, horarios, inicio) values ('${rex}', 'Da Rita', '1', '1x', '{09:00}', current_date);`);
  await entrar(db, tito);
  await db.query(`insert into public.medication_doses(medication_id, prevista_para) select id, now() from public.medications where nome = 'Da Rita'`);
  await entrar(db, rita);
  await db.query(`delete from public.medications where nome = 'Da Rita'`);
  assert.equal(await total('public.medication_doses'), 1);

  // Alda administra como antes; um estranho continua sem acesso.
  await entrar(db, alda);
  await db.exec(`update public.vaccinations set nome = 'V8'; update public.pets set raca = 'SRD' where id = '${rex}';`);
  assert.equal((await linha('select nome from public.vaccinations')).nome, 'V8');
  await recusa(`select public.guarda_mudar_permissao('${vera}', 'administrar')`, 'não divide a guarda dos seus pets');
  await entrar(db, zeca);
  assert.equal(await total('public.pets'), 0);
  await recusa(`insert into public.vaccinations(pet_id, nome, aplicada_em) values ('${rex}', 'x', current_date)`, 'row-level security');

  // Concluir não é aviso: nada de lembrete na Caixa.
  await servidor();
  assert.equal(await total(`public.notification_log where type = 'lembrete'`), 0);

  // Responsável: só quem registra; a pessoa é avisada uma vez.
  const avisos = (quem) => total(`public.notification_log where user_id = '${quem}' and title = 'Cuidado com você'`);
  await entrar(db, tito);
  await recusa(`update public.reminders set responsavel_id = '${vera}' where titulo = 'Banho'`, 'não registra cuidados');
  await recusa(`update public.reminders set responsavel_id = '${zeca}' where titulo = 'Banho'`, 'não registra cuidados');
  await recusa(`insert into public.reminders(tutor_id, tipo, titulo, proxima_em, responsavel_id) values ('${tito}', 'outro', 'x', now(), '${rita}')`, 'Escolha o pet');
  await db.query(`update public.reminders set responsavel_id = '${rita}'`);
  await db.query(`update public.reminders set responsavel_id = '${rita}'`);
  await servidor();
  assert.equal(await avisos(rita), 1, 'vários cuidados de uma vez, um aviso só');
  assert.match((await linha(`select body from public.notification_log where title = 'Cuidado com você'`)).body, /^Tito deixou mais de um cuidado/);
  await entrar(db, tito);
  await db.query(`update public.reminders set responsavel_id = '${alda}' where titulo = 'Unhas'`);
  await servidor();
  assert.equal((await linha(`select body from public.notification_log where title = 'Cuidado com você' and user_id = '${alda}'`)).body, 'Tito deixou com você: Unhas (Rex).');

  // Rita devolve o dela e assume o de outra pessoa, mas não passa adiante.
  await entrar(db, rita);
  await recusa(`update public.reminders set responsavel_id = '${tito}' where titulo = 'Unhas'`, DE_OUTRO);
  await db.query(`update public.reminders set responsavel_id = null where titulo = 'Banho'`);
  await db.query(`update public.reminders set responsavel_id = '${rita}' where titulo = 'Banho'`);
  await servidor();
  assert.equal(await avisos(rita), 1, 'quem assume não recebe aviso de si mesmo');

  // O push e a Caixa vão para a responsável; com a guarda pausada, para quem criou.
  const destino = async () => (await linha(`select public.lembrete_destinatario(tutor_id, responsavel_id, pet_id) d from public.reminders where titulo = 'Banho'`)).d;
  assert.equal(await destino(), rita);
  await db.exec(`insert into public.push_tokens(tutor_id, token, ativo, plataforma) values ('${rita}', 'ExponentPushToken[r]', true, 'android');
    update public.reminders set ultimo_aviso_em = null, proxima_em = now() + interval '1 hour';
    select public.aviso_lembrete_push();`);
  assert.deepEqual((await db.query(`select user_id, title from public.notification_log where type = 'lembrete'`)).rows, [{ user_id: rita, title: 'Banho' }]);
  await db.query(`update public.profiles set plano = 'gratis' where id = '${tito}'`);
  assert.equal(await destino(), tito);
  await db.query(`update public.profiles set plano = 'premium' where id = '${tito}'`);

  // Mudar para "só ver" ou sair solta os cuidados da pessoa.
  await entrar(db, tito);
  await db.query(`select public.guarda_mudar_permissao('${rita}', 'ver')`);
  assert.equal((await linha(`select responsavel_id r from public.reminders where titulo = 'Banho'`)).r, null);
  await entrar(db, rita);
  assert.equal((await linha(`select body from public.notification_log where title = 'Sua permissão mudou'`)).body, 'Agora você vê os dados de Rex, sem registrar.');
  await recusa(`insert into public.weights(pet_id, peso, medido_em) values ('${rex}', 9, current_date)`, SO_VER);
  await entrar(db, alda);
  await db.query('select public.guarda_sair()');
  await servidor();
  assert.equal(await total('public.reminders where responsavel_id is not null'), 0);

  // Apagar o pet e a conta continua funcionando.
  await entrar(db, tito);
  await db.query(`delete from public.pets where id = '${rex}'`);
  await servidor();
  await db.query(`delete from auth.users where id = '${rita}'`);
  assert.equal(await total(`public.pets where id = '${rex}'`), 0);
  console.log('Guarda: ver, registrar, administrar, responsável e destino do aviso, OK.');
} finally {
  await db.close();
}
