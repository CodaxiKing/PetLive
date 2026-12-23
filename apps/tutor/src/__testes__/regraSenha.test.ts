import { describe, expect, it } from 'vitest';
import { faltaNaSenhaNova } from '../auth/regraSenha';

describe('faltaNaSenhaNova', () => {
  it('aceita a senha que o servidor aceita', () => {
    expect(faltaNaSenhaNova('Petlive#2026')).toBeNull();
  });
  it('diz só o que falta', () => {
    expect(faltaNaSenhaNova('')).toBe('Crie uma senha.');
    expect(faltaNaSenhaNova('senha12345')).toBe('Falta na senha: uma letra maiúscula e um símbolo, como ! ou @.');
    expect(faltaNaSenhaNova('Petli#1')).toBe('Falta na senha: mais 1 caractere.');
    expect(faltaNaSenhaNova('abc')).toBe('Falta na senha: mais 5 caracteres, uma letra maiúscula, um número e um símbolo, como ! ou @.');
  });
  it('não conta acento como letra comum nem como símbolo', () => {
    expect(faltaNaSenhaNova('Éçãõ12345')).toBe('Falta na senha: uma letra maiúscula, uma letra minúscula e um símbolo, como ! ou @.');
  });
});
