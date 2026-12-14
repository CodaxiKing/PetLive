// Modelo de negócio do lojista: o que cada porte e cada ramo libera no painel,
// e a leitura de valores digitados. Rode com: pnpm run test:lojista
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirConta, menuDoPainel, padraoDaLoja, ramosDoPorte, recursosDoPainel, resumoDoModelo } from '../src/lib/lojista/modelo.ts';
import { centavos, diaCurto, diaLocal, documento, inteiro, prazo, reais, somarDias, textoDeCentavos } from '../src/lib/lojista/formato.ts';

const conta = (porte, ramos, extra = {}) => ({ definido: true, porte, ramos, limite_lojas: porte === 'rede' ? 5 : 1, lojas_proprias: 0, ...extra });
const nomes = (menu) => menu.map((i) => i.nome);

test('confere a conta e não aceita resposta estranha', () => {
  assert.deepEqual(conferirConta({ definido: false, porte: null, ramos: [], limite_lojas: 5, lojas_proprias: 0 }),
    { definido: false, porte: null, ramos: [], limite_lojas: 5, lojas_proprias: 0 });
  // Os ramos saem na ordem do painel, e campos a mais não passam.
  assert.deepEqual(conferirConta({ definido: true, porte: 'rede', ramos: ['hotel', 'petshop'], limite_lojas: 5, lojas_proprias: 2, segredo: 1 }),
    { definido: true, porte: 'rede', ramos: ['petshop', 'hotel'], limite_lojas: 5, lojas_proprias: 2 });
  for (const v of [null, [], {}, { definido: 'sim', porte: null, ramos: [], limite_lojas: 5, lojas_proprias: 0 },
    { definido: true, porte: 'gigante', ramos: ['petshop'], limite_lojas: 1, lojas_proprias: 0 },
    { definido: true, porte: 'toString', ramos: ['petshop'], limite_lojas: 1, lojas_proprias: 0 },
    { definido: true, porte: 'unica', ramos: ['padaria'], limite_lojas: 1, lojas_proprias: 0 },
    { definido: true, porte: 'unica', ramos: ['constructor'], limite_lojas: 1, lojas_proprias: 0 },
    { definido: true, porte: 'unica', ramos: [], limite_lojas: 1, lojas_proprias: 0 },
    { definido: false, porte: 'unica', ramos: ['petshop'], limite_lojas: 1, lojas_proprias: 0 },
    { definido: true, porte: 'unica', ramos: ['petshop'], limite_lojas: -1, lojas_proprias: 0 },
    { definido: true, porte: 'unica', ramos: ['petshop'], limite_lojas: 1, lojas_proprias: 1.5 }]) assert.throws(() => conferirConta(v));
});

test('sem loja, os ramos da conta decidem o que aparece', () => {
  const petshop = recursosDoPainel(conta('unica', ['petshop']), null, 0);
  assert.deepEqual([petshop.produtos, petshop.servicos, petshop.agenda, petshop.entrega, petshop.emergencias], [true, false, false, true, false]);
  assert.deepEqual(petshop.modelosServico, []);
  const clinica = recursosDoPainel(conta('unica', ['clinica']), null, 0);
  assert.deepEqual([clinica.produtos, clinica.servicos, clinica.emergencias, clinica.modelosServico], [true, true, true, ['horario']]);
  const tudo = recursosDoPainel(conta('rede', ['petshop', 'creche', 'hotel', 'passeador']), null, 0);
  assert.deepEqual(tudo.modelosServico, ['horario', 'passeio', 'dia', 'diarias']);
  assert.equal(tudo.variasLojas, true);
  assert.equal(tudo.consolidado, false, 'sem duas lojas não há o que comparar');
});

test('quem trabalha por conta própria não tem vitrine nem entrega', () => {
  const r = recursosDoPainel(conta('autonomo', ['passeador', 'outro']), null, 0);
  assert.deepEqual([r.produtos, r.entrega, r.servicos, r.variasLojas], [false, false, true, false]);
  assert.deepEqual(r.modelosServico, ['horario', 'passeio']);
  assert.ok(!ramosDoPorte('autonomo').includes('petshop'));
  assert.ok(ramosDoPorte('unica').includes('petshop'));
  assert.deepEqual(padraoDaLoja(conta('autonomo', ['passeador'])), { kind: 'passeador', oferece: 'servicos' });
  assert.deepEqual(padraoDaLoja(conta('autonomo', ['outro'])), { kind: 'outro', oferece: 'servicos' });
});

test('com a loja escolhida vale o cadastro dela', () => {
  const c = conta('rede', ['petshop', 'hotel'], { lojas_proprias: 2 });
  const hotel = recursosDoPainel(c, { kind: 'hotel', oferece: 'servicos' }, 2);
  assert.deepEqual([hotel.produtos, hotel.entrega, hotel.servicos, hotel.consolidado], [false, false, true, true]);
  assert.deepEqual(hotel.modelosServico, ['horario', 'diarias']);
  const loja = recursosDoPainel(c, { kind: 'petshop', oferece: 'produtos' }, 2);
  assert.deepEqual([loja.produtos, loja.servicos, loja.agenda, loja.modelosServico], [true, false, false, []]);
  // A clínica da rede tem emergências mesmo que a conta não tenha marcado clínica; a outra loja, não.
  assert.equal(recursosDoPainel(c, { kind: 'clinica', oferece: 'ambos' }, 2).emergencias, true);
  assert.equal(recursosDoPainel(conta('rede', ['clinica', 'petshop']), { kind: 'petshop', oferece: 'produtos' }, 2).emergencias, false);
  // Tipo que o painel não conhece não derruba a tela.
  assert.deepEqual(recursosDoPainel(c, { kind: 'aquario', oferece: 'ambos' }, 2).modelosServico, ['horario', 'diarias']);
});

test('o limite de lojas segue o porte', () => {
  assert.equal(recursosDoPainel(conta('unica', ['petshop']), null, 0).novaLoja, true);
  assert.equal(recursosDoPainel(conta('unica', ['petshop'], { lojas_proprias: 1 }), { kind: 'petshop', oferece: 'ambos' }, 1).novaLoja, false);
  assert.equal(recursosDoPainel(conta('rede', ['petshop'], { lojas_proprias: 4 }), null, 4).novaLoja, true);
  assert.equal(recursosDoPainel(conta('rede', ['petshop'], { lojas_proprias: 5 }), null, 5).novaLoja, false);
  // Gerente de duas lojas de outra pessoa, com modelo de uma loja: vê a troca de loja.
  assert.equal(recursosDoPainel(conta('unica', ['petshop']), { kind: 'petshop', oferece: 'ambos' }, 2).variasLojas, true);
});

test('o menu mostra só o que a loja usa', () => {
  const m = (c, loja, total = 1) => nomes(menuDoPainel(recursosDoPainel(c, loja, total), !!loja));
  assert.deepEqual(m(conta('unica', ['petshop']), null, 0), ['Visão geral', 'Minha conta']);
  assert.deepEqual(m(conta('unica', ['petshop']), { kind: 'petshop', oferece: 'produtos' }),
    ['Visão geral', 'Solicitações', 'Produtos', 'Configurações da loja', 'Minha conta']);
  assert.deepEqual(m(conta('autonomo', ['passeador']), { kind: 'passeador', oferece: 'servicos' }),
    ['Visão geral', 'Solicitações', 'Serviços', 'Agenda', 'Configurações da loja', 'Minha conta']);
  assert.deepEqual(m(conta('rede', ['clinica']), { kind: 'clinica', oferece: 'ambos' }, 2),
    ['Visão geral', 'Solicitações', 'Produtos e serviços', 'Agenda', 'Emergências', 'Minhas lojas', 'Configurações da loja', 'Minha conta']);
  assert.deepEqual(m(conta('rede', ['petshop']), null, 0), ['Visão geral', 'Minhas lojas', 'Minha conta']);
});

test('a sugestão da loja nova e o resumo saem dos ramos', () => {
  assert.deepEqual(padraoDaLoja(conta('unica', ['petshop'])), { kind: 'petshop', oferece: 'produtos' });
  assert.deepEqual(padraoDaLoja(conta('unica', ['banho_tosa', 'creche'])), { kind: 'banho_tosa', oferece: 'servicos' });
  assert.deepEqual(padraoDaLoja(conta('unica', ['petshop', 'banho_tosa'])), { kind: 'petshop', oferece: 'ambos' });
  assert.deepEqual(padraoDaLoja(conta('unica', [])), { kind: 'petshop', oferece: 'produtos' });
  const linhas = resumoDoModelo('rede', ['petshop', 'hotel']);
  assert.match(linhas[0], /Até 5 lojas/);
  assert.ok(linhas.some((l) => /retirada e entrega/.test(l)) && linhas.some((l) => /hospedagem por diária/.test(l)));
  assert.ok(!resumoDoModelo('autonomo', ['passeador']).some((l) => /Vitrine/.test(l)));
});

test('valores em reais: lê o que o lojista digita e recusa o que não é valor', () => {
  for (const [texto, esperado] of [['12', 1200], ['12,5', 1250], ['12,50', 1250], ['1.234,56', 123456], ['R$ 9,90', 990], ['0', 0], ['12.50', 1250], ['1234', 123400], ['1.234', 123400], ['12.345', 1234500]])
    assert.equal(centavos(texto), esperado, texto);
  for (const texto of ['', ' ', 'abc', '12,345', '-5', '1,2,3', '12..5', '1e3', '999999999999']) assert.equal(centavos(texto), null, texto);
  assert.equal(textoDeCentavos(15990), '159,90');
  assert.equal(textoDeCentavos(123456), '1234,56');
  assert.equal(textoDeCentavos(null), '');
  assert.equal(centavos(textoDeCentavos(123456)), 123456);
  assert.equal(reais(15990).replace(/\s/g, ' '), 'R$ 159,90');
  assert.equal(reais(null), '—');
  assert.deepEqual([inteiro('30', 5, 1440), inteiro(' 5 ', 5, 1440), inteiro('4', 5, 1440), inteiro('3.5', 0, 9), inteiro('', 0, 9)], [30, 5, null, null, null]);
});

test('datas no fuso das lojas e documento com pontuação', () => {
  // 02:30 UTC ainda é o dia anterior em São Paulo.
  assert.equal(diaLocal('2027-01-19T02:30:00Z'), '2027-01-18');
  assert.equal(somarDias('2027-01-31', 1), '2027-02-01');
  assert.equal(somarDias('2027-03-01', -1), '2027-02-28');
  assert.match(diaCurto('2027-01-18'), /seg.*18\/01/);
  const agora = Date.parse('2027-01-18T12:00:00Z');
  assert.deepEqual([prazo('2027-01-18T12:12:00Z', agora), prazo('2027-01-18T15:00:00Z', agora), prazo('2027-01-18T11:00:00Z', agora), prazo(null, agora), prazo('2027-01-25T12:00:00Z', agora)],
    ['em 12 min', 'em 3 h', 'vencido', null, 'em 7 dias']);
  assert.equal(documento('11222333000181'), '11.222.333/0001-81');
  assert.equal(documento('52998224725'), '529.982.247-25');
  assert.equal(documento(null), '—');
});
