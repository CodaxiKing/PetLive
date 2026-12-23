// Avisos com o painel do lojista aberto. Rode com: pnpm run test:lojista
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { novidades, pendentesDasLojas, tituloDaAba } from '../src/lib/lojista/avisos.ts';

const pedido = (id, extra = {}) => ({ id, numero: 7, itens: [{ nome: 'Ração', qty: 2 }, { nome: 'Coleira', qty: 1 }], servico: null, tutor: 'Ana', ...extra });
const loja = (id, nome, pedidos = [], emergencias = []) => ({ id, nome, pedidos, emergencias });

test('emergência vem antes de pedido, e só a que ninguém viu', () => {
  const lista = pendentesDasLojas([loja('a', 'Vet', [pedido('p')], [
    { id: 'e1', status: 'enviada', eta_min: 9, pet: { nome: 'Rex' } }, { id: 'e2', status: 'vista', eta_min: 5, pet: null }])], false);
  assert.deepEqual(lista.map(p => [p.id, p.titulo, p.texto, p.href]), [
    ['e1', 'Emergência a caminho', 'Rex chega em cerca de 9 min', '/lojista/emergencias'],
    ['p', 'Pedido novo nº 7', 'Ana: 2× Ração, Coleira', '/lojista/solicitacoes']]);
});

test('com mais de uma loja, diz de qual é', () => {
  const lista = pendentesDasLojas([loja('a', 'Centro', [pedido('p', { servico: { name: 'Banho' }, tutor: null })]), loja('b', 'Praia')], true);
  assert.equal(lista[0].texto, 'Banho · Centro');
  assert.equal(lista[0].loja, 'a');
});

test('ao abrir o painel pedido não é novidade, emergência é; depois, só o que chegou', () => {
  const agora = pendentesDasLojas([loja('a', 'Vet', [pedido('1'), pedido('2')])], false);
  assert.deepEqual(novidades(null, agora), []);
  const comSos = pendentesDasLojas([loja('a', 'Vet', [pedido('1')], [{ id: 'e', status: 'enviada', eta_min: null, pet: null }])], false);
  assert.deepEqual(novidades(null, comSos).map(p => p.id), ['e']);
  assert.deepEqual(novidades(new Set(['1']), agora).map(p => p.id), ['2']);
  assert.deepEqual(novidades(new Set(['1', '2']), agora), []);
});

test('título da aba troca a contagem sem repetir', () => {
  assert.equal(tituloDaAba('Painel da loja', 2), '(2) Painel da loja');
  assert.equal(tituloDaAba('(2) Painel da loja', 3), '(3) Painel da loja');
  assert.equal(tituloDaAba('(99+) Painel da loja', 0), 'Painel da loja');
  assert.equal(tituloDaAba('Painel', 120), '(99+) Painel');
});
