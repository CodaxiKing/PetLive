// Modo Google do mapa: só os lugares próprios do PetLive por perto (lojas
// aprovadas, indicações de tutores e destaques pagos ativos).
// Rode com: node supabase/tests/testar-lugares-proprios.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const admin = () => db.exec('reset role');
const tutor = '4a000000-0000-4000-8000-000000000001';
const lugar = (n) => `5a000000-0000-4000-8000-00000000000${n}`;
const buscar = (args = {}) => db.query(
  'select id, nome from public.lugares_proprios_por_perto($1, $2, $3, $4, $5, $6, $7) order by distancia_km',
  [-22.9, -43.2, args.categoria ?? null, args.busca ?? null, args.raio ?? 3, args.h24 ?? null, args.grupo ?? 'servicos'],
).then((r) => r.rows.map((l) => l.nome));

try {
  await db.exec(`insert into auth.users(id, raw_user_meta_data) values ('${tutor}', '{"name":"Ana"}');
    insert into public.profiles(id, nome) values ('${tutor}', 'Ana') on conflict do nothing;
    insert into public.places(id, fonte, fonte_id, nome, categoria, lat, lng, aberto_24h) values
      ('${lugar(1)}', 'osm', 'node/1', 'Importado OSM', 'clinica', -22.9, -43.2, false),
      ('${lugar(2)}', 'tutor', 'tutor/2', 'Indicado por tutor', 'petshop', -22.901, -43.2, false),
      ('${lugar(3)}', 'osm', 'node/3', 'Loja aprovada', 'clinica', -22.902, -43.2, true),
      ('${lugar(4)}', 'osm', 'node/4', 'Loja em análise', 'clinica', -22.903, -43.2, false),
      ('${lugar(5)}', 'overture', 'ov/5', 'Com destaque', 'banho_tosa', -22.904, -43.2, false),
      ('${lugar(6)}', 'osm', 'node/6', 'Destaque vencido', 'banho_tosa', -22.905, -43.2, false),
      ('${lugar(7)}', 'tutor', 'tutor/7', 'Parque indicado', 'parque', -22.906, -43.2, false),
      ('${lugar(8)}', 'tutor', 'tutor/8', 'Indicado longe', 'petshop', -23.5, -43.2, false);
    insert into public.stores(name, status, place_id) values ('Loja A', 'aprovada', '${lugar(3)}'), ('Loja B', 'em_analise', '${lugar(4)}');
    insert into public.lugares_destaques_pagos(lugar_id, pagamento_ref, pagamento_confirmado_em, inicio_em, fim_em) values
      ('${lugar(5)}', 'pg-1', now() - interval '1 day', now() - interval '1 day', now() + interval '6 days'),
      ('${lugar(6)}', 'pg-2', now() - interval '9 days', now() - interval '9 days', now() - interval '1 day');`);

  // Sem conta, nada.
  await entrar(db, '00000000-0000-0000-0000-000000000000', 'anon');
  await assert.rejects(buscar(), /permission denied/);

  await entrar(db, tutor);
  // Só os próprios: nada importado, nem loja fora do ar, nem destaque vencido, nem longe.
  assert.deepEqual(await buscar(), ['Indicado por tutor', 'Loja aprovada', 'Com destaque']);
  // Filtros iguais aos de lugares_por_perto.
  assert.deepEqual(await buscar({ categoria: 'clinica' }), ['Loja aprovada']);
  assert.deepEqual(await buscar({ h24: true }), ['Loja aprovada']);
  assert.deepEqual(await buscar({ busca: 'destaque' }), ['Com destaque']);
  assert.deepEqual(await buscar({ grupo: 'pet_friendly' }), ['Parque indicado']);
  assert.deepEqual(await buscar({ raio: 100 }), ['Indicado por tutor', 'Loja aprovada', 'Com destaque', 'Indicado longe']);

  // Vínculo com o Google: só o servidor grava.
  const vincular = (pares) => db.query('select public.vincular_lugares_google($1::jsonb) as n', [JSON.stringify(pares)]).then((r) => r.rows[0].n);
  await assert.rejects(vincular([{ lugar_id: lugar(3), google_place_id: 'ChIJ-loja' }]), /permission denied/);
  await entrar(db, null, 'service_role');
  assert.equal(await vincular([{ lugar_id: lugar(3), google_place_id: 'ChIJ-loja' }, { lugar_id: lugar(5), google_place_id: 'ChIJ-destaque' }]), 2);
  // Não troca vínculo existente nem repete o mesmo place_id em outro lugar.
  assert.equal(await vincular([{ lugar_id: lugar(3), google_place_id: 'ChIJ-outro' }, { lugar_id: lugar(2), google_place_id: 'ChIJ-loja' }]), 0);
  await assert.rejects(vincular({ nao: 'lista' }), /inválida/);

  await entrar(db, tutor);
  const vinculos = await db.query('select nome, google_place_id from public.lugares_proprios_por_perto($1, $2) order by distancia_km', [-22.9, -43.2]).then((r) => r.rows);
  assert.deepEqual(vinculos.map((l) => l.google_place_id), [null, 'ChIJ-loja', 'ChIJ-destaque']);

  // Destaque pago no lugar do PetLive acende também no pin do Google ligado a ele.
  const destaques = (ids) => db.query('select public.destaques_lugares($1::text[]) as r', [ids]).then((r) => r.rows[0].r.destaques.map((d) => d.lugar_id).sort());
  assert.deepEqual(await destaques(['ChIJ-destaque', 'ChIJ-loja', lugar(5)]), [lugar(5), 'ChIJ-destaque'].sort());
  // Destaque pago no id do Google acende no lugar do PetLive ligado a ele.
  await admin();
  await db.exec(`insert into public.lugares_destaques_pagos(lugar_id, pagamento_ref, pagamento_confirmado_em, inicio_em, fim_em)
    values ('ChIJ-loja', 'pg-3', now(), now() - interval '1 minute', now() + interval '1 day')`);
  await entrar(db, tutor);
  assert.deepEqual(await destaques([lugar(3)]), [lugar(3)]);

  console.log('Tudo certo: lugares próprios do mapa no modo Google');
} finally {
  await db.close();
}
