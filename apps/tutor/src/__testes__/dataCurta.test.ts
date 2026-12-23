import { expect, it } from 'vitest';
import { dataCurta } from '../lembretes/dataCurta';

const hoje = new Date(2026, 11, 23);

it('mostra o ano só quando não é o atual', () => {
  expect(dataCurta('2026-12-24', hoje)).toBe('qui, 24 de dez.');
  expect(dataCurta('2026-12-24T09:00:00', hoje)).toBe('qui, 24 de dez.');
  expect(dataCurta('2027-12-23', hoje)).toBe('qui, 23 de dez. de 2027');
  expect(dataCurta('2027-01-01', hoje)).toBe('sex, 1 de jan. de 2027');
  expect(dataCurta('2025-12-31', hoje)).toBe('qua, 31 de dez. de 2025');
});
