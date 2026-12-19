// Modo Google do mapa: só os lugares próprios do PetLive por perto (lojas
// aprovadas, indicações de tutores e destaques pagos ativos).
// Rode com: node supabase/tests/testar-lugares-proprios.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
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

  console.log('Tudo certo: lugares próprios do mapa no modo Google');
} finally {
  await db.close();
}
