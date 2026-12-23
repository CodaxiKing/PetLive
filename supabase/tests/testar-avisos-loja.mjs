// Avisos da loja no celular: pedido novo, lembrete antes do prazo (um só) e
// emergência a caminho da clínica.
// Rode com: node supabase/tests/testar-avisos-loja.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const tutor = '4e000000-0000-4000-8000-000000000001', dona = '4e000000-0000-4000-8000-000000000002', saiu = '4e000000-0000-4000-8000-000000000003';
const loja = '5e000000-0000-4000-8000-000000000001', clinica = '5e000000-0000-4000-8000-000000000002';
const produto = '6e000000-0000-4000-8000-000000000001', pet = '7e000000-0000-4000-8000-000000000001';
const db = await montarBanco();
const um = (sql, args = []) => db.query(sql, args).then((r) => r.rows[0]?.r);
/** O que saiu para o celular desde a última conferida. */
const enviados = async () => {
  await db.exec('reset role');
  const { rows } = await db.query('select body from public._envios order by id');
  await db.exec('truncate public._envios');
  return rows.map(({ body }) => [body.to, body.title, body.priority, body.data.url]);
};
const pedir = async () => {
  await entrar(db, tutor);
  return um("select public.solicitacao_criar($1, $2::jsonb, 'retirada') as r", [loja, JSON.stringify([{ product_id: produto, qty: 1 }])]);
};
const lembrar = async () => { await db.exec('reset role'); return um('select public.solicitacoes_lembrar_loja() as r'); };
const faltam = (id, min) => db.query("update public.requests set expira_em = now() + make_interval(mins => $2) where id = $1", [id, min]);
try {
  await db.exec(`create table public._envios(id serial primary key, body jsonb);
    create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 1000)
      returns bigint language sql as $$insert into public._envios(body) values (body) returning id::bigint$$;
    insert into auth.users(id, raw_user_meta_data) values ('${tutor}', '{"name":"Ana"}'), ('${dona}', '{"name":"Dora"}'), ('${saiu}', '{"name":"Zeca"}');
    insert into public.pets(id, tutor_id, nome, especie) values ('${pet}', '${tutor}', 'Rex', 'cao');
    insert into public.push_tokens(tutor_id, token, plataforma, ativo) values
      ('${tutor}', 'ExponentPushToken[tutor00000000]', 'android', true), ('${dona}', 'ExponentPushToken[dona000000000]', 'android', true),
      ('${dona}', 'ExponentPushToken[velho00000000]', 'android', false), ('${saiu}', 'ExponentPushToken[saiu000000000]', 'ios', true);
    insert into public.stores(id, name, status, kind, oferece, lat, lng, emergencia_24h) values
      ('${loja}', 'Patinhas', 'aprovada', 'petshop', 'ambos', -22.95, -43.18, false), ('${clinica}', 'Vet 24h', 'aprovada', 'clinica', 'servicos', -22.951, -43.184, true);
    insert into public.store_members(store_id, user_id, role, active) values
      ('${loja}', '${dona}', 'owner', true), ('${loja}', '${saiu}', 'staff', false), ('${clinica}', '${dona}', 'owner', true);
    insert into public.products(id, store_id, name, price_cents, stock) values ('${produto}', '${loja}', 'Ração', 18990, 50);
    insert into public.carteirinha_links(codigo, pet_id, tutor_id, secoes, conteudo, expira_em, tipo)
      values ('FICHA123', '${pet}', '${tutor}', '{dados}', '{}', now() + interval '6 hours', 'emergencia');`);
  const DONA = 'ExponentPushToken[dona000000000]', TUTOR = 'ExponentPushToken[tutor00000000]';

  // Pedido novo: toca só no celular ativo de quem ainda é da equipe.
  const a = await pedir();
  assert.deepEqual(await enviados(), [[DONA, 'Nova solicitação', 'high', `/loja-painel/pedido/${a.id}`]]);

  // Prazo de 60 min: antes da metade não lembra; depois lembra uma vez só.
  assert.equal(await lembrar(), 0);
  await faltam(a.id, 31);
  assert.equal(await lembrar(), 0);
  await faltam(a.id, 29);
  assert.equal(await lembrar(), 1);
  assert.equal(await lembrar(), 0);
  assert.deepEqual(await enviados(), [[DONA, 'Pedido esperando resposta', 'high', `/loja-painel/pedido/${a.id}`]]);
  assert.match(await um("select body as r from public.notification_log where title = 'Pedido esperando resposta'"), /vence em 29 min\. Responda no painel\./);

  // Respondido, vencido ou com prazo curto demais: sem lembrete.
  const b = await pedir(); await db.exec('reset role');
  await faltam(b.id, 10); await db.query("update public.requests set status = 'confirmada' where id = $1", [b.id]);
  const c = await pedir(); await db.exec('reset role'); await faltam(c.id, -1);
  assert.equal(await lembrar(), 0);
  await faltam(c.id, 2); await db.query('update public.stores set response_deadline_min = 5 where id = $1', [loja]);
  assert.equal(await lembrar(), 0);
  await enviados();

  // Emergência: toca no celular da clínica, e a resposta toca no do tutor.
  await entrar(db, tutor);
  const e = await um("select public.sos_chegada_criar($1, $2, 'FICHA123', 9) as r", [clinica, pet]);
  assert.deepEqual(await enviados(), [[DONA, 'Emergência a caminho', 'high', `/loja-painel/emergencia/${e}`]]);
  await entrar(db, dona);
  await um("select public.sos_chegada_responder($1, 'vista') as r", [e]);
  const resposta = await enviados();
  assert.equal(resposta.length, 1);
  assert.deepEqual(resposta[0].slice(0, 3), [TUTOR, 'A clínica viu a ficha', 'high']);

  // Só o servidor dispara lembretes, e o agendamento existe uma vez.
  await entrar(db, dona);
  await assert.rejects(um('select public.solicitacoes_lembrar_loja() as r'), /permission denied/);
  console.log('avisos da loja: ok');
  process.exit(0);
} catch (e) {
  console.error(e);
  process.exit(1);
}
