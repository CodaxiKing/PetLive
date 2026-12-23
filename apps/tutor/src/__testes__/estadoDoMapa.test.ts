import { expect, it } from 'vitest';
import { estadoDoMapa } from '../mapa/estadoDoMapa';

const bem = { erro: null, semRede: false, semLocal: false, carregando: false, quantos: 3 };

it('escolhe um cartão só, na ordem do que mais ajuda', () => {
  expect(estadoDoMapa(bem)).toBeNull();
  expect(estadoDoMapa({ ...bem, erro: 'x', semRede: true, quantos: 0 })).toBe('erro');
  expect(estadoDoMapa({ ...bem, semRede: true, semLocal: true })).toBe('sem_rede');
  expect(estadoDoMapa({ ...bem, semLocal: true, carregando: true, quantos: 0 })).toBe('sem_local');
  expect(estadoDoMapa({ ...bem, quantos: 0 })).toBe('vazio');
  expect(estadoDoMapa({ ...bem, quantos: 0, carregando: true })).toBeNull();
});
