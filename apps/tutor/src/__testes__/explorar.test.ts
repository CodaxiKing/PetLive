import { describe, expect, it } from 'vitest';
import { conviteDaVez, podeExplorar } from '../inicio/explorar';

const agora = Date.parse('2026-12-23T12:00:00Z');
const ha = (dias: number) => new Date(agora - dias * 86_400_000).toISOString();

describe('essencial primeiro', () => {
  it('libera os convites com uma semana de conta ou com os primeiros passos feitos', () => {
    expect(podeExplorar(ha(0), false, agora)).toBe(false);
    expect(podeExplorar(ha(6), false, agora)).toBe(false);
    expect(podeExplorar(ha(7), false, agora)).toBe(true);
    expect(podeExplorar(ha(0), true, agora)).toBe(true);
    expect(podeExplorar(undefined, false, agora)).toBe(true);
  });

  it('mostra um convite por vez, troca a cada três dias e passa por todos', () => {
    expect(conviteDaVez(ha(9), true, agora).chave).toBe(conviteDaVez(ha(11), true, agora).chave);
    expect(conviteDaVez(ha(9), true, agora).chave).not.toBe(conviteDaVez(ha(12), true, agora).chave);
    const vistos = (comunidade: boolean) => new Set(Array.from({ length: 30 }, (_, d) => conviteDaVez(ha(7 + d), comunidade, agora).chave));
    expect(vistos(true).size).toBe(5);
    expect(vistos(false).has('comunidade')).toBe(false);
  });
});
