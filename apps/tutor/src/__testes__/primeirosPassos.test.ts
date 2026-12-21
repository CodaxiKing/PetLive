import { describe, expect, it } from 'vitest';
import { passosFeitos, primeirosPassos } from '../inicio/primeirosPassos';

const pet = { id: 'p1', veterinario: null as string | null };

describe('primeiros passos do Início', () => {
  it('começa com os três passos por fazer', () => {
    const passos = primeirosPassos({ pet, vacinas: 0, lembretes: [] });
    expect(passos.map((p) => p.chave)).toEqual(['vacina', 'rotina', 'veterinario']);
    expect(passosFeitos(passos)).toBe(0);
  });

  it('marca cada passo pelo dado do pet', () => {
    const passos = primeirosPassos({
      pet: { ...pet, veterinario: ' Dra. Lia ' },
      vacinas: 2,
      lembretes: [{ pet_id: 'p1', origem: 'rotina' }],
    });
    expect(passosFeitos(passos)).toBe(3);
  });

  it('não conta rotina de outro pet, lembrete manual nem veterinário em branco', () => {
    const passos = primeirosPassos({
      pet: { ...pet, veterinario: '   ' },
      vacinas: 0,
      lembretes: [{ pet_id: 'p2', origem: 'rotina' }, { pet_id: 'p1', origem: 'manual' }],
    });
    expect(passosFeitos(passos)).toBe(0);
    // Rotina sem pet vale para todos.
    expect(primeirosPassos({ pet, vacinas: 0, lembretes: [{ pet_id: null, origem: 'rotina' }] })[1].feito).toBe(true);
  });
});
