// Aba Lojas: só lojas aprovadas, no raio, com ao menos um serviço ativo com preço.
// Rode com: node supabase/tests/testar-lojas-aba.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const tutor = '4b000000-0000-4000-8000-000000000001';
const loja = (n) => `6b000000-0000-4000-8000-00000000000${n}`;
const buscar = (args = {}) => db.query(
  'select public.lojas_aba($1, $2, $3, $4) as r',
  [args.lat ?? -22.9, args.lng ?? -43.2, args.raio ?? 5, args.kind ?? null],
).then((r) => r.rows[0].r);
const nomes = (lista) => lista.map((l) => l.name);

try {
  await db.exec(`insert into auth.users(id, raw_user_meta_data) values ('${tutor}', '{"name":"Ana"}');
    insert into public.profiles(id, nome) values ('${tutor}', 'Ana') on conflict do nothing;
    insert into public.stores(id, name, kind, oferece, status, lat, lng) values
      ('${loja(1)}', 'Clínica Perto', 'clinica', 'servicos', 'aprovada', -22.901, -43.2),
      ('${loja(2)}', 'Hotel Diária', 'hotel', 'servicos', 'aprovada', -22.91, -43.2),
      ('${loja(3)}', 'Sem preço', 'banho_tosa', 'servicos', 'aprovada', -22.902, -43.2),
      ('${loja(4)}', 'Em análise', 'clinica', 'servicos', 'em_analise', -22.903, -43.2),
      ('${loja(5)}', 'Longe', 'clinica', 'servicos', 'aprovada', -23.5, -43.2),
      ('${loja(6)}', 'Só produtos', 'petshop', 'produtos', 'aprovada', -22.904, -43.2),
      ('${loja(7)}', 'Inativo', 'banho_tosa', 'servicos', 'aprovada', -22.905, -43.2);
    insert into public.services(store_id, name, modelo, price_cents, active) values
      ('${loja(1)}', 'Consulta', 'horario', 15000, true),
      ('${loja(1)}', 'Vacina', 'horario', 9000, true),
      ('${loja(3)}', 'Banho', 'horario', null, true),
      ('${loja(4)}', 'Consulta', 'horario', 10000, true),
      ('${loja(5)}', 'Consulta', 'horario', 10000, true),
      ('${loja(6)}', 'Banho', 'horario', 5000, true),
      ('${loja(7)}', 'Tosa', 'horario', 7000, false);
    insert into public.services(id, store_id, name, modelo, price_cents, active) values
      ('7b000000-0000-4000-8000-000000000001', '${loja(2)}', 'Hospedagem', 'diarias', null, true);
    insert into public.lodging_rates(service_id, size, night_cents) values
      ('7b000000-0000-4000-8000-000000000001', 'pequeno', 8000),
      ('7b000000-0000-4000-8000-000000000001', 'grande', 12000);`);

  // Sem conta, nada.
  await entrar(db, '00000000-0000-0000-0000-000000000000', 'anon');
  await assert.rejects(buscar(), /permission denied/);

  await entrar(db, tutor);
  const lista = await buscar();
  // Só aprovadas, no raio, que oferecem serviço e têm algum preço ativo; ordem por distância.
  assert.deepEqual(nomes(lista), ['Clínica Perto', 'Hotel Diária']);
  const [clinica, hotel] = lista;
  assert.equal(clinica.a_partir_cents, 9000);
  assert.equal(clinica.qtd_servicos, 2);
  assert.deepEqual(clinica.servicos, ['Vacina', 'Consulta']);
  // Preço do hotel vem da diária mais barata.
  assert.equal(hotel.a_partir_cents, 8000);
  assert.ok(hotel.distancia_km > clinica.distancia_km);
  assert.equal(typeof clinica.aberta, 'boolean');

  // Filtro por tipo e raio.
  assert.deepEqual(nomes(await buscar({ kind: 'hotel' })), ['Hotel Diária']);
  assert.deepEqual(nomes(await buscar({ raio: 0.5 })), ['Clínica Perto']);
  assert.deepEqual(nomes(await buscar({ raio: 100 })), ['Clínica Perto', 'Hotel Diária']); // raio máximo de 50 km
  assert.deepEqual(nomes(await buscar({ raio: 100, lat: -23.5 })), ['Longe']);
  await assert.rejects(buscar({ kind: 'mercado' }), /Tipo de loja inválido/);

  // Função de preço é interna.
  await assert.rejects(db.query(`select public.servico_preco_minimo('7b000000-0000-4000-8000-000000000001')`), /permission denied/);

  console.log('Tudo certo: aba Lojas');
} finally {
  await db.close();
}
