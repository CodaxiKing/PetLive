const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/**
 * '2026-12-24' -> 'qui, 24 de dez.'; em outro ano, 'qui, 23 de dez. de 2027',
 * para não parecer que é agora. Montado à mão: o Intl do Hermes varia por aparelho.
 */
export function dataCurta(iso: string, hoje: Date): string {
  const [a, m, d] = iso.split('T')[0].split('-').map(Number)
  const dia = `${DIAS[new Date(a, m - 1, d).getDay()]}, ${d} de ${MESES[m - 1]}.`
  return a === hoje.getFullYear() ? dia : `${dia} de ${a}`
}
