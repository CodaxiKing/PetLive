// Diário de saúde: um registro por pet e dia, só para quem cuida do pet,
// com sintomas, guarda compartilhada, avisos de alteração relevante e LGPD.
// Rode com: node supabase/tests/testar-diario-saude.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const tutor = '49000000-0000-4000-8000-000000000001';
const cotutor = '49000000-0000-4000-8000-000000000002';
const outro = '49000000-0000-4000-8000-000000000003';
const pet = '79000000-0000-4000-8000-000000000001';
const admin = () => db.exec('reset role');
const linhas = (sql, args = []) => db.query(sql, args).then((r) => r.rows);
const dia = (atras) => linhas('select (current_date - $1::int)::text as d', [atras]).then((r) => r[0].d);
const salvar = (data, valores, anotacao = null, sintomas = []) =>
  linhas('select public.diario_salvar($1, $2::date, $3::jsonb, $4, $5::jsonb) as r', [pet, data, JSON.stringify(valores), anotacao, JSON.stringify(sintomas)]).then((r) => r[0].r);
const alertas = () => linhas('select public.diario_alertas($1) as r', [pet]).then((r) => r[0].r);

try {
  await db.exec(`insert into auth.users(id, raw_user_meta_data) values ('${tutor}', '{"name":"Ana"}'), ('${cotutor}', '{"name":"Bia"}'), ('${outro}', '{"name":"Caio"}');
    insert into public.profiles(id, nome) values ('${tutor}', 'Ana'), ('${cotutor}', 'Bia'), ('${outro}', 'Caio') on conflict do nothing;
    update public.profiles set plano = 'premium' where id = '${tutor}';
    insert into public.pets(id, tutor_id, nome, especie) values ('${pet}', '${tutor}', 'Rex', 'cao');
    insert into public.pet_members(pet_id, user_id, role, criado_por) values ('${pet}', '${cotutor}', 'guardian', '${tutor}');`);
  const [hoje, ontem, anteontem] = [await dia(0), await dia(1), await dia(2)];

  // Quem não cuida do pet não registra nem lê.
  await entrar(db, outro);
  await assert.rejects(salvar(hoje, { humor: 'normal' }), /Sem acesso/);

  // Validações.
  await entrar(db, tutor);
  await assert.rejects(salvar(hoje, {}), /pelo menos um item/);
  await assert.rejects(salvar(hoje, { humor: 'feliz demais' }), /uma das opções/);
  await assert.rejects(salvar(await dia(-3), { humor: 'normal' }), /últimos 90 dias/);
  await assert.rejects(salvar(await dia(120), { humor: 'normal' }), /últimos 90 dias/);
  await assert.rejects(salvar(hoje, { humor: 'normal' }, null, [{ nome: 'Tosse', foto_path: `${outro}/diario/x.jpg` }]), /foto/);
  await assert.rejects(salvar(hoje, { humor: 'normal' }, null, [{ nome: '  ' }]), /nome/);

  // Primeiro registro do dia, com sintoma e foto na pasta de quem registra.
  let r = await salvar(anteontem, { humor: 'quieto', apetite: 'pouco', fezes: 'normal' }, ' Comeu metade ', [
    { nome: 'Tosse', anotacao: 'De manhã', foto_path: `${tutor}/diario/a.jpg` },
  ]);
  assert.equal(r.novo, true);
  assert.deepEqual(r.alertas, [], 'um dia só de apetite reduzido não gera aviso');
  assert.match(r.aviso, /não faz diagnóstico/);
  let reg = (await linhas('select * from public.diario_saude where pet_id = $1', [pet]))[0];
  assert.equal(reg.anotacao, 'Comeu metade');
  assert.equal(reg.criado_por, tutor);
  let sintomas = await linhas('select * from public.diario_sintomas where registro_id = $1', [reg.id]);
  assert.equal(sintomas.length, 1);

  // Salvar o mesmo dia substitui (não duplica) e devolve a foto que saiu.
  r = await salvar(anteontem, { apetite: 'pouco' }, null, [{ id: sintomas[0].id, nome: 'Tosse seca' }, { nome: 'Espirros' }]);
  assert.equal(r.novo, false);
  assert.deepEqual(r.fotos_removidas, [`${tutor}/diario/a.jpg`]);
  reg = (await linhas('select * from public.diario_saude where pet_id = $1', [pet]))[0];
  assert.equal(reg.humor, null, 'o que foi desmarcado sai do registro');
  sintomas = await linhas('select nome from public.diario_sintomas where registro_id = $1 order by nome', [reg.id]);
  assert.deepEqual(sintomas.map((s) => s.nome), ['Espirros', 'Tosse seca']);
  r = await salvar(anteontem, { apetite: 'pouco' });
  assert.equal((await linhas('select 1 from public.diario_sintomas')).length, 0, 'lista vazia tira os sintomas');

  // Quem divide a guarda registra; o titular é avisado e vê o autor.
  await entrar(db, cotutor);
  r = await salvar(ontem, { apetite: 'nao_comeu', energia: 'baixa' });
  assert.equal(r.novo, true);
  assert.deepEqual(r.alertas.map((a) => [a.indicador, a.titulo, a.dias, a.urgente]), [['apetite', 'Apetite reduzido', 2, false]]);
  assert.match(r.alertas[0].texto, /veterinário/);
  await admin();
  assert.equal((await linhas("select 1 from public.notification_log where user_id = $1 and type = 'guarda' and body like '%diário de saúde%'", [tutor])).length, 1);
  assert.equal((await linhas("select 1 from public.pet_activity where pet_id = $1 and tipo = 'diario'", [pet])).length, 2);

  // Vários dias seguidos e sinais urgentes; um aviso por indicador, urgente primeiro.
  await entrar(db, tutor);
  r = await salvar(hoje, { apetite: 'nao_comeu', energia: 'muito_baixa', urina: 'com_sangue', coceira: 'intensa' });
  assert.deepEqual(r.alertas.map((a) => [a.indicador, a.titulo, a.dias, a.urgente]), [
    ['urina', 'Sangue na urina', 1, true],
    ['apetite', 'Sem comer', 2, true],
    ['energia', 'Pouca energia', 2, false],
  ]);
  assert.match(r.alertas[0].texto, /Procure um veterinário agora/);
  // O dia que voltou ao normal encerra a sequência.
  r = await salvar(hoje, { apetite: 'normal', energia: 'normal', urina: 'normal' });
  assert.deepEqual(r.alertas, []);
  assert.deepEqual((await alertas()).alertas, []);

  // RLS: outra conta não lê nem apaga; quem cuida lê.
  await entrar(db, outro);
  assert.equal((await linhas('select 1 from public.diario_saude')).length, 0);
  assert.deepEqual((await alertas()).alertas, []);
  await db.query('delete from public.diario_saude where pet_id = $1', [pet]);
  await entrar(db, cotutor);
  assert.equal((await linhas('select 1 from public.diario_saude')).length, 3);
  await assert.rejects(db.query("insert into public.diario_saude(pet_id, data, humor) values ($1, current_date - 5, 'normal')", [pet]), /permission denied/);

  // Sem o Premium do titular, a guarda fica suspensa.
  await admin();
  await db.query("update public.profiles set plano = 'gratis' where id = $1", [tutor]);
  await entrar(db, cotutor);
  assert.equal((await linhas('select 1 from public.diario_saude')).length, 0);
  await assert.rejects(salvar(hoje, { humor: 'normal' }), /Sem acesso/);
  await admin();
  await db.query("update public.profiles set plano = 'premium' where id = $1", [tutor]);

  // Exportação LGPD: o titular leva tudo do pet; quem ajudou, o que registrou.
  await entrar(db, tutor);
  await salvar(hoje, { apetite: 'normal' }, null, [{ nome: 'Tosse', foto_path: `${tutor}/diario/b.jpg` }]);
  let exp = (await linhas('select public.exportar_meus_dados() as r'))[0].r.diario_de_saude;
  assert.equal(exp.length, 3);
  assert.deepEqual(exp[2].sintomas, [{ nome: 'Tosse', anotacao: null, tem_foto: true }]);
  assert.equal(exp[1].registrado_por_mim, false);
  await entrar(db, cotutor);
  exp = (await linhas('select public.exportar_meus_dados() as r'))[0].r.diario_de_saude;
  assert.deepEqual(exp.map((e) => [e.pet, e.data, e.registrado_por_mim]), [['Rex', ontem, true]]);
  await entrar(db, outro);
  assert.deepEqual((await linhas('select public.exportar_meus_dados() as r'))[0].r.diario_de_saude, []);

  // Pet em memória não recebe registros; apagar o pet leva o diário junto.
  await entrar(db, tutor);
  await db.query('delete from public.diario_saude where pet_id = $1 and data = $2', [pet, anteontem]);
  assert.equal((await linhas('select 1 from public.diario_saude')).length, 2);
  await admin();
  await db.query('update public.pets set em_memoria = true where id = $1', [pet]);
  await entrar(db, tutor);
  await assert.rejects(salvar(hoje, { humor: 'normal' }), /em memória/);
  await admin();
  await db.query('delete from public.pets where id = $1', [pet]);
  assert.equal((await linhas('select 1 from public.diario_saude')).length, 0);
  assert.equal((await linhas('select 1 from public.diario_sintomas')).length, 0);

  console.log('Tudo certo');
} finally {
  await db.close();
}
