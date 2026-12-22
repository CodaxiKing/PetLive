// Alerta de clima: região aproximada, escolhas, Não perturbe, um aviso por
// dia, pets desligados, quem lê o quê e exportação.
// Rode com: node supabase/tests/testar-clima.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const [ana, bia, nina, tom] = [1, 2, 3, 4].map((n) => `9${n}000000-0000-4000-8000-000000000001`);
const um = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const servidor = () => entrar(db, null, 'service_role');
const definir = (lat, lng, origem = 'celular', fuso = 'America/Sao_Paulo') =>
  db.query('select public.clima_regiao_definir($1, $2, $3, $4, $5)', [lat, lng, 'Laranjeiras, Rio de Janeiro', origem, fuso]);
const paraAvisar = async (quando) => (await um('select public.clima_para_avisar(null, 200, $1) r', [quando])).r;
try {
  await db.exec(`insert into auth.users(id, raw_user_meta_data) values ('${ana}', '{"name":"Ana"}'), ('${bia}', '{"name":"Bia"}');
    insert into public.pets(id, tutor_id, nome, especie, raca) values ('${nina}', '${ana}', 'Nina', 'cao', 'Samoieda'), ('${tom}', '${ana}', 'Tom', 'cao', 'SRD');`);

  await entrar(db, ana);
  await assert.rejects(db.query("select public.clima_prefs_salvar(true, true, true, true, 7, '{}')"), /região primeiro/);
  await definir(-22.93456, -43.18765);
  let p = await um('select * from public.clima_prefs');
  assert.deepEqual([p.lat, p.lng, p.celula], ['-22.95', '-43.20', '-22.95,-43.20'], 'só a região aproximada é guardada');
  assert.ok(p.expira_em && p.calor && !p.frio);
  await assert.rejects(definir(200, 0), /inválida/);
  await db.query(`select public.clima_prefs_salvar(true, true, true, true, 8, array['${tom}']::uuid[])`);
  await definir(-22.93, -43.19);
  p = await um('select * from public.clima_prefs');
  assert.deepEqual([p.hora_manha, p.trocas], [8, 1], 'atualizar a mesma região mantém as escolhas e não conta como troca');

  // Ninguém lê a região alheia, nem chama o que é do servidor.
  await entrar(db, bia);
  assert.equal((await db.query('select * from public.clima_prefs')).rows.length, 0);
  for (const sql of ['select * from public.clima_previsao', `select public.clima_contexto('${ana}')`, `select public.clima_avisar('${ana}', 'calor', 'x', 'y')`]) {
    await assert.rejects(db.query(sql), /permission denied/);
  }
  await entrar(db, null, 'anon');
  await assert.rejects(definir(-22, -43), /permission denied/);

  await servidor();
  assert.equal((await db.query('select * from public.clima_pendentes()')).rows.length, 1);
  await db.exec(`insert into public.clima_previsao(celula, lat, lng, expira_em) values ('-22.95,-43.20', -22.95, -43.20, now() + interval '30 minutes')`);
  assert.equal((await db.query('select * from public.clima_pendentes()')).rows.length, 0, 'previsão em dia não é buscada de novo');

  // Não perturbe padrão: das 22h às 7h, no fuso da região.
  assert.equal((await paraAvisar('2027-01-10T09:30:00Z')).itens.length, 0, '6h30 no Rio');
  const { itens: [ctx], ultimo } = await paraAvisar('2027-01-10T10:30:00Z');
  assert.equal(ultimo, ana);
  assert.deepEqual(ctx.pets.map((x) => [x.nome, x.avisar]), [['Nina', true], ['Tom', false]]);
  assert.deepEqual((await um('select public.clima_para_avisar($1) r', [ana])).r, { ultimo: null, itens: [] }, 'a página seguinte termina');

  const avisar = async (tipo) => (await um(`select public.clima_avisar('${ana}', $1, 'Calor forte', 'Passeie cedo') r`, [tipo])).r;
  assert.deepEqual([await avisar('calor'), await avisar('calor'), await avisar('extremo')], [true, false, true]);
  await entrar(db, null, 'postgres');
  assert.deepEqual((await db.query("select type, deep_link from public.notification_log where type = 'clima'")).rows, Array(2).fill({ type: 'clima', deep_link: '/clima' }));

  // Avisos desligados na conta: fora da fila.
  await db.exec(`update public.profiles set notificacoes_ativas = false where id = '${ana}'`);
  assert.equal((await paraAvisar('2027-01-10T15:00:00Z')).itens.length, 0);
  await db.exec(`update public.profiles set notificacoes_ativas = true where id = '${ana}'`);

  await entrar(db, ana);
  const dados = (await um('select public.exportar_meus_dados() r')).r;
  assert.equal(dados.clima_regiao.nome, 'Laranjeiras, Rio de Janeiro');
  assert.equal(dados.clima_avisos.length, 2);

  // Limite de trocas por dia; a cidade escolhida à mão não vence.
  await definir(-23.55, -46.63, 'cidade');
  assert.equal((await um('select expira_em from public.clima_prefs')).expira_em, null);
  await assert.rejects(async () => { for (let i = 0; i < 25; i++) await definir(-10 - i, -50); }, /muitas vezes/);

  // Região vencida some sozinha; desligar apaga.
  await entrar(db, null, 'postgres');
  await db.exec("update public.clima_prefs set trocas = 1");
  await entrar(db, ana);
  await definir(-29, -50, 'celular', 'Fuso/Inexistente');
  assert.equal((await um('select fuso from public.clima_prefs')).fuso, 'America/Sao_Paulo');
  await entrar(db, null, 'postgres');
  await db.exec("update public.clima_prefs set expira_em = now() - interval '1 minute'");
  assert.equal((await um(`select public.clima_contexto('${ana}') r`)).r, null);
  await db.exec('select * from public.clima_pendentes()');
  assert.equal((await um('select count(*)::int n from public.clima_prefs')).n, 0);
  await entrar(db, ana);
  await definir(-22.93, -43.19);
  await db.query('select public.clima_desligar()');
  assert.equal((await db.query('select * from public.clima_prefs')).rows.length, 0);
  console.log('Clima: região aproximada, escolhas, Não perturbe, um aviso por dia, acesso e exportação, OK.');
} finally {
  await db.close();
}
