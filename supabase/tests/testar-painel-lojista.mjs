// Painel do lojista: modelo de negócio da conta (porte e ramos), limite de
// lojas pelo porte, visão da loja, horários, folgas, catálogo de produtos e de
// serviços nos quatro modelos, solicitações vistas pela loja e agenda.
// Rode com: node supabase/tests/testar-painel-lojista.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const id = (n) => `4c000000-0000-4000-8000-00000000000${n}`;
const dono = id(1), gerente = id(2), equipe = id(3), tutor = id(4), estranho = id(5);
const CNPJ = '11.222.333/0001-81';
const um = (sql, args = []) => db.query(sql, args).then((r) => r.rows[0]?.r);
const admin = () => db.exec('reset role');
/** A chamada precisa falhar com uma mensagem que contenha o trecho. */
async function recusa(trecho, sql, args = []) {
  await assert.rejects(db.query(sql, args), (e) => { assert.match(e.message, trecho); return true; });
}

try {
  await db.exec(`insert into auth.users(id, raw_user_meta_data) values
    ('${dono}', '{"name":"Dora Dona"}'), ('${gerente}', '{"name":"Gil Gerente"}'), ('${equipe}', '{"name":"Eva Equipe"}'),
    ('${tutor}', '{"name":"Tito Tutor Silva"}'), ('${estranho}', '{"name":"Zeca"}');`);

  // ---------- Modelo de negócio ----------
  await entrar(db, dono);
  assert.deepEqual(await um('select public.lojista_conta() as r'), { definido: false, porte: null, ramos: [], limite_lojas: 5, lojas_proprias: 0 });
  await recusa(/tamanho do negócio/, "select public.lojista_modelo_salvar('gigante', array['petshop'])");
  await recusa(/pelo menos um tipo/, "select public.lojista_modelo_salvar('unica', '{}')");
  await recusa(/inválido/, "select public.lojista_modelo_salvar('unica', array['padaria'])");
  assert.deepEqual(await um("select public.lojista_modelo_salvar('unica', array['petshop', 'banho_tosa', 'petshop']) as r"),
    { definido: true, porte: 'unica', ramos: ['banho_tosa', 'petshop'], limite_lojas: 1, lojas_proprias: 0 });

  // Uma loja só: a segunda é recusada até mudar o modelo.
  const loja = await um("select public.loja_criar('Pet Bom', 'petshop', 'ambos', $1, 'Dora') as r", [CNPJ]);
  await recusa(/uma loja só/, "select public.loja_criar('Pet Bom 2', 'petshop', 'ambos', $1, 'Dora')", [CNPJ]);
  await um("select public.lojista_modelo_salvar('rede', array['petshop', 'hotel']) as r");
  const filial = await um("select public.loja_criar('Pet Bom Filial', 'hotel', 'servicos', $1, 'Dora') as r", [CNPJ]);
  // Com duas lojas não dá para voltar a "uma loja".
  await recusa(/tem 2 lojas/, "select public.lojista_modelo_salvar('unica', array['petshop'])");
  await recusa(/tem 2 lojas/, "select public.lojista_modelo_salvar('autonomo', array['passeador'])");
  assert.equal((await um('select public.lojista_conta() as r')).lojas_proprias, 2);

  // Conta sem modelo (cadastro pelo app, antes da pergunta) segue com o limite antigo.
  await entrar(db, estranho);
  for (let i = 0; i < 5; i++) await um("select public.loja_criar('Outra', 'petshop', 'ambos', $1, null) as r", [CNPJ]);
  await recusa(/Limite de lojas/, "select public.loja_criar('Outra 6', 'petshop', 'ambos', $1, null)", [CNPJ]);

  await admin();
  await db.query("insert into public.store_members(store_id, user_id, role) values ($1, $2, 'manager'), ($1, $3, 'staff')", [loja, gerente, equipe]);

  // ---------- Visão da loja ----------
  await entrar(db, estranho);
  await recusa(/não disponível/, 'select public.loja_painel($1)', [loja]);
  await recusa(/não disponível/, 'select public.loja_produtos($1)', [loja]);
  await recusa(/não disponível/, "select public.loja_solicitacoes($1, 'aguardando')", [loja]);
  await recusa(/não disponível/, 'select public.loja_agenda($1, current_date, 7)', [loja]);

  await entrar(db, dono);
  let painel = await um('select public.loja_painel($1) as r', [loja]);
  assert.equal(painel.papel, 'owner');
  assert.equal(painel.loja.documento, '11222333000181');
  assert.equal(painel.numeros.faturamento_30d_cents, 0);
  assert.deepEqual(painel.horarios, []);
  await entrar(db, equipe);
  painel = await um('select public.loja_painel($1) as r', [loja]);
  assert.equal(painel.papel, 'staff');
  assert.equal(painel.loja.documento, null, 'a equipe não vê o documento');
  assert.equal(painel.numeros.faturamento_30d_cents, null, 'a equipe não vê faturamento');
  assert.deepEqual(painel.documentos, []);

  // ---------- Horários e folgas ----------
  await recusa(/dono ou o gerente/, "select public.loja_horarios_salvar($1, '[]'::jsonb)", [loja]);
  await entrar(db, gerente);
  await recusa(/fechar depois de abrir/, 'select public.loja_horarios_salvar($1, $2::jsonb)', [loja, JSON.stringify([{ weekday: 1, opens: '18:00', closes: '09:00' }])]);
  await recusa(/cruzando/, 'select public.loja_horarios_salvar($1, $2::jsonb)',
    [loja, JSON.stringify([{ weekday: 1, opens: '09:00', closes: '13:00' }, { weekday: 1, opens: '12:00', closes: '18:00' }])]);
  await recusa(/inválidos/, 'select public.loja_horarios_salvar($1, $2::jsonb)', [loja, JSON.stringify([{ weekday: 1, opens: 'cedo', closes: '18:00' }])]);
  await recusa(/fechar depois de abrir/, 'select public.loja_horarios_salvar($1, $2::jsonb)', [loja, JSON.stringify([{ weekday: 9, opens: '09:00', closes: '18:00' }])]);
  const semana = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opens: '08:00', closes: '12:00' }));
  semana.push({ weekday: 1, opens: '13:00', closes: '18:00' });
  await db.query('select public.loja_horarios_salvar($1, $2::jsonb)', [loja, JSON.stringify(semana)]);
  painel = await um('select public.loja_painel($1) as r', [loja]);
  assert.equal(painel.horarios.length, 8);
  assert.deepEqual(painel.horarios.filter((h) => h.weekday === 1), [{ weekday: 1, opens: '08:00', closes: '12:00' }, { weekday: 1, opens: '13:00', closes: '18:00' }]);
  // Salvar de novo troca a semana, não soma.
  await db.query('select public.loja_horarios_salvar($1, $2::jsonb)', [loja, JSON.stringify(semana.slice(0, 7))]);
  assert.equal((await um('select public.loja_painel($1) as r', [loja])).horarios.length, 7);

  await recusa(/terminar depois/, "select public.loja_folga_salvar($1, now() + interval '2 days', now() + interval '1 day', null)", [loja]);
  await recusa(/já passou/, "select public.loja_folga_salvar($1, now() - interval '3 days', now() - interval '1 day', null)", [loja]);
  const folga = await um("select public.loja_folga_salvar($1, now() + interval '10 days', now() + interval '12 days', ' Férias ') as r", [loja]);
  assert.equal((await um('select public.loja_painel($1) as r', [loja])).folgas[0].reason, 'Férias');
  await entrar(db, equipe);
  await recusa(/não encontrada/, 'select public.loja_folga_remover($1)', [folga]);
  await entrar(db, gerente);
  await db.query('select public.loja_folga_remover($1)', [folga]);
  assert.deepEqual((await um('select public.loja_painel($1) as r', [loja])).folgas, []);

  // ---------- Produtos ----------
  await entrar(db, equipe);
  await recusa(/dono ou o gerente/, "select public.loja_produto_salvar($1, null, '{\"name\":\"Ração\",\"price_cents\":1000}'::jsonb)", [loja]);
  await entrar(db, gerente);
  await recusa(/nome do produto/, "select public.loja_produto_salvar($1, null, '{\"price_cents\":1000}'::jsonb)", [loja]);
  await recusa(/preço/, "select public.loja_produto_salvar($1, null, '{\"name\":\"Ração\"}'::jsonb)", [loja]);
  await recusa(/não editável/, "select public.loja_produto_salvar($1, null, '{\"name\":\"Ração\",\"price_cents\":1000,\"bloqueado_admin\":false}'::jsonb)", [loja]);
  await recusa(/Confira os dados/, "select public.loja_produto_salvar($1, null, '{\"name\":\"Ração\",\"price_cents\":-5}'::jsonb)", [loja]);
  await recusa(/Confira os dados/, "select public.loja_produto_salvar($1, null, '{\"name\":\"Ração\",\"price_cents\":\"caro\"}'::jsonb)", [loja]);
  const racao = await um('select public.loja_produto_salvar($1, null, $2::jsonb) as r',
    [loja, JSON.stringify({ name: ' Ração 10 kg ', price_cents: 15990, categoria: 'racao', stock: 3, stock_min: 5, description: ' Adulto ' })]);
  // Criação recusada não deixa produto pela metade.
  let produtos = await um('select public.loja_produtos($1) as r', [loja]);
  assert.equal(produtos.length, 1);
  assert.deepEqual([produtos[0].name, produtos[0].description, produtos[0].stock, produtos[0].categoria, produtos[0].active], ['Ração 10 kg', 'Adulto', 3, 'racao', true]);
  // Só o campo enviado muda; descrição vazia apaga.
  await db.query("select public.loja_produto_salvar($1, $2, '{\"price_cents\":14990,\"description\":\"\"}'::jsonb)", [loja, racao]);
  produtos = await um('select public.loja_produtos($1) as r', [loja]);
  assert.deepEqual([produtos[0].price_cents, produtos[0].description, produtos[0].stock], [14990, null, 3]);
  // Produto de outra loja não é mexido.
  await entrar(db, dono);
  await recusa(/só com serviços/, "select public.loja_produto_salvar($1, null, '{\"name\":\"Ração\",\"price_cents\":1000}'::jsonb)", [filial]);
  await entrar(db, estranho);
  await recusa(/dono ou o gerente/, "select public.loja_produto_salvar($1, $2, '{\"price_cents\":1}'::jsonb)", [loja, racao]);
  await recusa(/não encontrado/, 'select public.loja_produto_estoque($1, 99)', [racao]);
  // A equipe acerta o estoque.
  await entrar(db, equipe);
  await recusa(/inválido/, 'select public.loja_produto_estoque($1, -1)', [racao]);
  await db.query('select public.loja_produto_estoque($1, 20)', [racao]);
  assert.equal((await um('select public.loja_produtos($1) as r', [loja]))[0].stock, 20);
  assert.equal((await um('select public.loja_painel($1) as r', [loja])).numeros.estoque_baixo, 0);

  // ---------- Serviços ----------
  await entrar(db, gerente);
  await recusa(/duração e o preço/, "select public.loja_servico_salvar($1, null, '{\"name\":\"Banho\"}'::jsonb)", [loja]);
  const banho = await um('select public.loja_servico_salvar($1, null, $2::jsonb) as r',
    [loja, JSON.stringify({ name: 'Banho', duration_min: 60, price_cents: 6000, capacity: 2, buffer_min: 10 })]);
  await recusa(/não muda/, "select public.loja_servico_salvar($1, $2, '{\"modelo\":\"passeio\"}'::jsonb)", [loja, banho]);
  await recusa(/Só clínicas/, "select public.loja_servico_salvar($1, $2, '{\"tipo_clinico\":\"consulta\"}'::jsonb)", [loja, banho]);
  await recusa(/só para hospedagem/, "select public.loja_servico_salvar($1, $2, '{\"tarifas\":{\"pequeno\":1}}'::jsonb)", [loja, banho]);
  await recusa(/Confira os dados/, "select public.loja_servico_salvar($1, $2, '{\"capacity\":0}'::jsonb)", [loja, banho]);

  // Passeio: sem regras não fica ativo; com regras, sim.
  await recusa(/preços e os dias/, "select public.loja_servico_salvar($1, null, '{\"name\":\"Passeio\",\"modelo\":\"passeio\"}'::jsonb)", [loja]);
  await recusa(/Confira os dados/, 'select public.loja_servico_salvar($1, null, $2::jsonb)',
    [loja, JSON.stringify({ name: 'Passeio', modelo: 'passeio', passeio: { price_30_cents: 3000, price_60_cents: 5000, window_start: '19:00', window_end: '07:00' } })]);
  const passeio = await um('select public.loja_servico_salvar($1, null, $2::jsonb) as r',
    [loja, JSON.stringify({ name: 'Passeio', modelo: 'passeio', passeio: { price_30_cents: 3000, price_60_cents: 5000, max_pets: 2, weekdays: [5, 1, 1, 3] } })]);
  // Creche.
  await recusa(/preço do dia/, "select public.loja_servico_salvar($1, null, '{\"name\":\"Creche\",\"modelo\":\"dia\",\"capacity\":10}'::jsonb)", [loja]);
  const creche = await um('select public.loja_servico_salvar($1, null, $2::jsonb) as r', [loja, JSON.stringify({ name: 'Creche', modelo: 'dia', capacity: 10,
    entrada_ate: '09:00', retirada_desde: '17:00', planos: [{ period: 'dia', price_cents: 7000 }, { period: 'dia', price_cents: 7000, package_days: 5, package_cents: 30000 }] })]);
  // Hotel na filial (só serviços).
  await entrar(db, dono);
  await recusa(/três portes/, 'select public.loja_servico_salvar($1, null, $2::jsonb)', [filial, JSON.stringify({ name: 'Hotel', modelo: 'diarias', tarifas: { pequeno: 8000 } })]);
  const hotel = await um('select public.loja_servico_salvar($1, null, $2::jsonb) as r', [filial, JSON.stringify({ name: 'Hotel', modelo: 'diarias', capacity: 6,
    tarifas: { pequeno: 8000, medio: 9000, grande: 11000 }, extras: [{ nome: 'Banho na saída', price_cents: 5000 }, { nome: 'Passeio extra', price_cents: 1500, por_dia: true }] })]);
  await db.query('select public.loja_servico_salvar($1, $2, $3::jsonb)', [filial, hotel, JSON.stringify({ extras: [{ nome: 'Banho na saída', price_cents: 5500 }] })]);
  const servFilial = await um('select public.loja_servicos($1) as r', [filial]);
  assert.deepEqual(servFilial[0].tarifas, { pequeno: 8000, medio: 9000, grande: 11000 });
  assert.deepEqual(servFilial[0].extras.map((e) => [e.nome, e.price_cents, e.active]), [['Banho na saída', 5500, true]]);

  await entrar(db, gerente);
  const servicos = Object.fromEntries((await um('select public.loja_servicos($1) as r', [loja])).map((s) => [s.id, s]));
  assert.equal(Object.keys(servicos).length, 3, 'criações recusadas não deixam serviço pela metade');
  assert.deepEqual([servicos[banho].duration_min, servicos[banho].capacity, servicos[banho].buffer_min], [60, 2, 10]);
  assert.deepEqual(servicos[passeio].passeio, { price_30_cents: 3000, price_60_cents: 5000, radius_km: 3, max_pets: 2, weekdays: [1, 3, 5], window_start: '07:00', window_end: '19:00' });
  assert.equal(servicos[creche].planos.length, 2);
  assert.deepEqual([servicos[creche].entrada_ate, servicos[creche].retirada_desde], ['09:00', '17:00']);
  // Desligar o serviço.
  await db.query("select public.loja_servico_salvar($1, $2, '{\"active\":false}'::jsonb)", [loja, creche]);
  assert.equal((await um('select public.loja_painel($1) as r', [loja])).numeros.servicos_ativos, 2);

  // ---------- Solicitações e agenda ----------
  await admin();
  const pet = (await db.query("insert into public.pets(tutor_id, nome, especie) values ($1, 'Thor', 'cao') returning id", [tutor])).rows[0].id;
  const pedido = async (campos) => {
    const base = { user_id: tutor, store_id: loja, kind: 'produto', status: 'enviada', fulfillment: 'retirada', total_cents: 14990, subtotal_cents: 14990, ...campos };
    const cols = Object.keys(base);
    return (await db.query(`insert into public.requests(${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(base))).rows[0].id;
  };
  const novo = await pedido({ message: 'Sem pressa', endereco_texto: null });
  await db.query("insert into public.request_items(request_id, product_id, nome, qty, unit_cents) values ($1, $2, 'Ração 10 kg', 1, 14990)", [novo, racao]);
  await pedido({ status: 'aguardando_pagamento', pay_method: 'pix_app' });
  await pedido({ status: 'concluida', total_cents: 5000 });
  await pedido({ status: 'recusada', motivo: 'Sem estoque' });
  const amanha = "(((now() at time zone 'America/Sao_Paulo')::date + 1) + time '10:00') at time zone 'America/Sao_Paulo'";
  const reserva = (await db.query(`insert into public.requests(user_id, store_id, kind, status, service_id, pet_id, starts_at, ends_at, total_cents)
    values ($1, $2, 'servico', 'confirmada', $3, $4, ${amanha}, ${amanha} + interval '1 hour', 6000) returning id`, [tutor, loja, banho, pet])).rows[0].id;
  await db.query(`insert into public.requests(user_id, store_id, kind, status, service_id, pet_id, starts_at, ends_at, total_cents)
    values ($1, $2, 'servico', 'cancelada', $3, $4, ${amanha}, ${amanha} + interval '1 hour', 6000)`, [tutor, loja, banho, pet]);

  await entrar(db, equipe);
  const aguardando = await um("select public.loja_solicitacoes($1, 'aguardando') as r", [loja]);
  assert.equal(aguardando.length, 1, 'pedido esperando o Pix não chega à loja');
  assert.equal(aguardando[0].id, novo);
  assert.equal(aguardando[0].tutor, 'Tito', 'só o primeiro nome do tutor');
  assert.deepEqual(aguardando[0].itens, [{ nome: 'Ração 10 kg', qty: 1, unit_cents: 14990 }]);
  assert.ok(!('user_id' in aguardando[0]) && !('telefone' in aguardando[0]) && !('codigo_entrega' in aguardando[0]));
  assert.equal((await um("select public.loja_solicitacoes($1, 'abertas') as r", [loja])).length, 1);
  assert.equal((await um("select public.loja_solicitacoes($1, 'encerradas') as r", [loja])).length, 3);
  await recusa(/Filtro inválido/, "select public.loja_solicitacoes($1, 'todas')", [loja]);

  // A loja confirma pelo fluxo que já existia; os números acompanham.
  await db.query("select public.solicitacao_mudar($1, 'confirmada', null, null)", [novo]);
  let numeros = (await um('select public.loja_painel($1) as r', [loja])).numeros;
  assert.deepEqual([numeros.aguardando, numeros.abertos, numeros.concluidos_30d, numeros.faturamento_30d_cents], [0, 2, 1, null]);
  assert.equal((await um('select public.loja_produtos($1) as r', [loja]))[0].stock, 19, 'confirmar baixa o estoque');

  let agenda = await um("select public.loja_agenda($1, (now() at time zone 'America/Sao_Paulo')::date, 7) as r", [loja]);
  assert.equal(agenda.reservas.length, 1, 'reserva cancelada sai da agenda');
  assert.deepEqual([agenda.reservas[0].id, agenda.reservas[0].servico.name, agenda.reservas[0].pet.nome, agenda.reservas[0].tutor], [reserva, 'Banho', 'Thor', 'Tito']);
  agenda = await um("select public.loja_agenda($1, (now() at time zone 'America/Sao_Paulo')::date + 2, 7) as r", [loja]);
  assert.equal(agenda.reservas.length, 0);
  await recusa(/Período inválido/, 'select public.loja_agenda($1, current_date, 400)', [loja]);

  // ---------- Visão consolidada ----------
  await entrar(db, dono);
  const resumo = await um('select public.lojista_resumo() as r');
  assert.deepEqual(resumo.lojas.map((l) => l.name), ['Pet Bom', 'Pet Bom Filial']);
  assert.deepEqual(resumo.total, { aguardando: 0, abertos: 2, hoje: 0, concluidos_30d: 1, faturamento_30d_cents: 5000 });
  numeros = resumo.lojas[0].numeros;
  assert.equal(numeros.faturamento_30d_cents, 5000);
  await entrar(db, tutor);
  assert.deepEqual((await um('select public.lojista_resumo() as r')).lojas, []);

  // Sem login, nada.
  await entrar(db, null, 'anon');
  await assert.rejects(db.query('select public.lojista_conta()'));
  await assert.rejects(db.query('select public.loja_painel($1)', [loja]));
  console.log('OK painel do lojista');
} finally {
  await db.close();
}
