/**
 * Número do microchip do pet. O padrão atual (ISO 11784) tem 15 dígitos;
 * chips antigos têm 9 ou 10 caracteres, às vezes com letras. O app só
 * guarda o número: não consulta nenhum cadastro de microchips.
 */

/** Tira espaços, traços e pontos e passa as letras para maiúsculas. */
export function normalizarMicrochip(bruto: string | null | undefined): string {
  return String(bruto ?? '')
    .toUpperCase()
    .replace(/[\s.\-_/]/g, '')
}

/** Mensagem de erro, ou null quando está certo (vazio também vale). */
export function validarMicrochip(bruto: string): string | null {
  const numero = normalizarMicrochip(bruto)
  if (!numero) return null
  if (!/^[0-9A-Z]+$/.test(numero)) return 'O microchip tem só números e letras. Confira o que foi digitado.'
  if (numero.length < 9 || numero.length > 15) return 'O número do microchip tem de 9 a 15 caracteres (o mais comum são 15 dígitos).'
  return null
}

/** Para exibir: 15 dígitos em grupos de 3, o resto como está. */
export function formatarMicrochip(numero: string | null | undefined): string {
  const limpo = normalizarMicrochip(numero)
  return /^\d{15}$/.test(limpo) ? limpo.replace(/(\d{3})(?=\d)/g, '$1 ') : limpo
}
