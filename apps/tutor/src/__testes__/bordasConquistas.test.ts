import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it, vi } from 'vitest';

import { BORDAS, bordaLiberada, desenhoDaBorda, molduraDaBorda } from '../pets/bordas';
import { CONQUISTAS, lerEstadoConquistas, type Conquista } from '../pets/conquistas';

// O catálogo não fala com o servidor; o cliente fica de fora do teste.
vi.mock('../lib/supabase', () => ({ supabase: {} }));

const borda = (chave: string) => BORDAS.find((b) => b.chave === chave)!;
const MIGRACAO = readFileSync(join(__dirname, '..', '..', '..', '..', 'supabase', 'migrations', '20270117000000_conquistas_bordas.sql'), 'utf-8');

describe('bordas da foto do pet', () => {
  it('libera as livres, as conquistadas pelo pet e tudo no Premium', () => {
    const nada = new Set<Conquista>();
    expect(bordaLiberada(borda('ceu'), nada, false)).toBe(true);
    expect(bordaLiberada(borda('saude'), nada, false)).toBe(false);
    expect(bordaLiberada(borda('saude'), new Set<Conquista>(['primeira_vacina']), false)).toBe(true);
    expect(bordaLiberada(borda('festa'), new Set(CONQUISTAS.map((c) => c.chave)), false)).toBe(false);
    expect(BORDAS.every((b) => bordaLiberada(b, nada, true))).toBe(true);
  });

  it('trata borda desconhecida ou ausente como sem borda', () => {
    expect(desenhoDaBorda('de_outra_versao').chave).toBe('nenhuma');
    expect(molduraDaBorda(undefined)).toBeNull();
    expect(molduraDaBorda('ouro')).toEqual({ borderWidth: 4, borderColor: '#E3B23C' });
  });

  it('tem o mesmo catálogo e os mesmos requisitos da migração', () => {
    for (const b of BORDAS) expect(MIGRACAO).toContain(`'${b.chave}'`);
    for (const c of CONQUISTAS) expect(MIGRACAO).toContain(`'${c.chave}'`);
    for (const b of BORDAS.filter((x) => x.conquista)) expect(MIGRACAO).toContain(`('${b.chave}', '${b.conquista}')`);
    // As livres do app são exatamente as livres do servidor.
    const livres = BORDAS.filter((b) => !b.conquista && !b.premium).map((b) => `'${b.chave}'`).join(', ');
    expect(MIGRACAO).toContain(`p_borda in (${livres})`);
  });
});

describe('resposta de conferir_conquistas', () => {
  it('lê as conquistas e ignora as que este app não conhece', () => {
    const estado = lerEstadoConquistas({
      conquistas: [{ codigo: 'primeira_vacina', em: '2026-12-01T10:00:00Z' }, { codigo: 'do_futuro', em: '2026-12-02T10:00:00Z' }],
      novas: ['primeira_vacina', 'do_futuro'],
      borda: 'saude',
      premium: false,
    });
    expect([...estado.conquistas.keys()]).toEqual(['primeira_vacina']);
    expect(estado.novas).toEqual(['primeira_vacina']);
    expect(estado.borda).toBe('saude');
  });

  it('recusa resposta fora do formato', () => {
    expect(() => lerEstadoConquistas(null)).toThrow();
    expect(() => lerEstadoConquistas({ conquistas: [], novas: [], borda: 'ceu' })).toThrow();
  });
});
