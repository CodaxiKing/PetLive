import { describe, expect, it } from 'vitest';
import { dataEscrita, ehFilhote, sugerirPrimeiroLembrete } from '../lembretes/primeiroLembrete';

const hoje = new Date(2026, 11, 23, 15, 30);
const nina = { nome: 'Nina', sexo: 'femea', nascimento: '2022-05-10' };
const filhote = { ...nina, nascimento: '2026-10-01' };

describe('primeiro lembrete depois do cadastro', () => {
  it('adulto: um ano depois da última dose', () => {
    expect(sugerirPrimeiroLembrete('neste_mes', nina, hoje)?.data).toBe('23/12/2027');
    expect(sugerirPrimeiroLembrete('tres_meses', nina, hoje)?.data).toBe('23/09/2027');
    expect(sugerirPrimeiroLembrete('seis_meses', nina, hoje)?.data).toBe('23/06/2027');
  });

  it('filhote: poucas semanas depois; se já passou, avisa logo', () => {
    expect(sugerirPrimeiroLembrete('neste_mes', filhote, hoje)?.data).toBe('13/01/2027');
    expect(sugerirPrimeiroLembrete('tres_meses', filhote, hoje)?.data).toBe('26/12/2026');
  });

  it('um ano, nunca tomou ou não lembra: aviso em três dias', () => {
    for (const r of ['um_ano', 'nao_tomou', 'nao_sei'] as const) expect(sugerirPrimeiroLembrete(r, nina, hoje)?.data).toBe('26/12/2026');
  });

  it('data certa: usa a data, aceita hoje e recusa futuro ou vazio', () => {
    expect(sugerirPrimeiroLembrete('data', nina, hoje, new Date(2026, 8, 5))?.data).toBe('05/09/2027');
    expect(sugerirPrimeiroLembrete('data', nina, hoje, new Date(2026, 11, 23))?.data).toBe('23/12/2027');
    expect(sugerirPrimeiroLembrete('data', nina, hoje, new Date(2024, 0, 1))?.data).toBe('26/12/2026');
    expect(sugerirPrimeiroLembrete('data', nina, hoje, new Date(2026, 11, 24))).toBeNull();
    expect(sugerirPrimeiroLembrete('data', nina, hoje)).toBeNull();
  });

  it('nunca sugere hoje nem o passado', () => {
    for (let d = 0; d < 800; d += 1) {
      const s = sugerirPrimeiroLembrete('data', d % 2 ? nina : filhote, hoje, new Date(2026, 11, 23 - d))!;
      const [dia, mes, ano] = s.data.split('/').map(Number);
      expect(new Date(ano, mes - 1, dia).getTime()).toBeGreaterThan(hoje.getTime());
    }
  });

  it('sem nascimento trata como adulto; escreve a data por extenso', () => {
    expect(ehFilhote(null, hoje)).toBe(false);
    expect(ehFilhote('lixo', hoje)).toBe(false);
    expect(dataEscrita('05/09/2027')).toBe('5 de setembro de 2027');
  });
});
