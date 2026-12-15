/**
 * Controle de validade de remédios, suplementos e alimentos. Só regras.
 * O app mostra a data que o tutor leu na embalagem e avisa antes de vencer;
 * não diz se um produto vencido pode ou não ser usado.
 */
import { dataParaExibicao, dataParaIso } from '../pets/types'

/** A partir de quantos dias antes o item aparece como "vence logo". */
export const DIAS_AVISO_VALIDADE = 30
/** Quantos dias antes do vencimento o lembrete avisa. */
export const DIAS_LEMBRETE_VALIDADE = 7

export const AVISO_VALIDADE = 'Use a data impressa na embalagem. Se ela só traz mês e ano, vale o último dia do mês. Na dúvida sobre um produto vencido, pergunte ao veterinário.'

export type TipoItemValidade = 'remedio' | 'suplemento' | 'alimento'

export type ItemValidade = {
  id: string
  tipo: TipoItemValidade
  nome: string
  validade: string | null
  lembreteId: string | null
}

export const ROTULO_TIPO_VALIDADE: Record<TipoItemValidade, string> = { remedio: 'Remédio', suplemento: 'Suplemento', alimento: 'Alimento' }

export type SituacaoValidade = { tipo: 'vencido' | 'vence_logo' | 'ok'; dias: number }

function diasEntre(deIso: string, ateIso: string): number {
  const [a1, m1, d1] = deIso.split('-').map(Number)
  const [a2, m2, d2] = ateIso.split('-').map(Number)
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000)
}

function somarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10)
}

/** `dias` é quanto falta (negativo quando já venceu). No dia da validade ainda vale. */
export function situacaoValidade(validade: string | null, hoje: string): SituacaoValidade | null {
  if (!validade) return null
  const dias = diasEntre(hoje, validade)
  return { tipo: dias < 0 ? 'vencido' : dias <= DIAS_AVISO_VALIDADE ? 'vence_logo' : 'ok', dias }
}

export function textoValidade(validade: string | null, hoje: string): string {
  const s = situacaoValidade(validade, hoje)
  if (!s || !validade) return 'Sem validade cadastrada'
  const data = dataParaExibicao(validade)
  if (s.tipo === 'vencido') return `Venceu em ${data}`
  if (s.dias === 0) return 'Vence hoje'
  if (s.tipo === 'vence_logo') return `Vence em ${s.dias} ${s.dias === 1 ? 'dia' : 'dias'} (${data})`
  return `Validade: ${data}`
}

/**
 * Aceita 'dd/mm/aaaa' ou 'mm/aaaa' (último dia do mês). Vazio tira a validade.
 * Datas passadas valem: o tutor pode estar registrando algo já vencido.
 */
export function conferirValidade(texto: string, hoje: string): { erro: string } | { validade: string | null } {
  const limpo = texto.trim()
  if (!limpo) return { validade: null }
  const digitos = limpo.replace(/\D/g, '')
  let iso: string | null = null
  if (digitos.length === 6) {
    const mes = Number(digitos.slice(0, 2))
    const ano = Number(digitos.slice(2))
    if (mes >= 1 && mes <= 12) iso = new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10)
  } else {
    iso = dataParaIso(limpo)
  }
  if (!iso) return { erro: 'Digite a validade como dd/mm/aaaa ou mm/aaaa.' }
  const ano = Number(iso.slice(0, 4))
  if (ano < 2000) return { erro: 'Confira o ano da validade.' }
  if (diasEntre(hoje, iso) > 3660) return { erro: 'A validade está mais de 10 anos à frente. Confira a data.' }
  return { validade: iso }
}

/**
 * Lembrete que avisa antes de vencer. Null quando não há o que avisar: sem
 * validade, já vencido ou tão perto que a própria tela já mostra.
 */
export function lembreteDaValidade(nome: string, petNome: string, validade: string | null, hoje: string, horario = '09:00'): { titulo: string; proxima_em: string } | null {
  if (!validade) return null
  const dia = somarDias(validade, -DIAS_LEMBRETE_VALIDADE)
  if (dia <= hoje) return null
  return { titulo: `${nome} (${petNome}) vence em ${dataParaExibicao(validade)}`.slice(0, 120), proxima_em: `${dia}T${horario}:00` }
}

/** Vencidos primeiro, depois os que vencem antes; sem validade por último, por nome. */
export function ordenarPorValidade<T extends Pick<ItemValidade, 'nome' | 'validade'>>(itens: T[]): T[] {
  return [...itens].sort((a, b) => {
    if (a.validade && b.validade) return a.validade.localeCompare(b.validade) || a.nome.localeCompare(b.nome, 'pt-BR')
    if (a.validade) return -1
    if (b.validade) return 1
    return a.nome.localeCompare(b.nome, 'pt-BR')
  })
}

/** Frase do topo da tela: quantos venceram e quantos vencem logo. */
export function resumoValidades(itens: Pick<ItemValidade, 'validade'>[], hoje: string): string | null {
  let vencidos = 0
  let logo = 0
  for (const i of itens) {
    const s = situacaoValidade(i.validade, hoje)
    if (s?.tipo === 'vencido') vencidos += 1
    else if (s?.tipo === 'vence_logo') logo += 1
  }
  if (vencidos === 0 && logo === 0) return null
  const partes: string[] = []
  if (vencidos > 0) partes.push(`${vencidos} ${vencidos === 1 ? 'vencido' : 'vencidos'}`)
  if (logo > 0) partes.push(`${logo} ${logo === 1 ? 'vence' : 'vencem'} nos próximos ${DIAS_AVISO_VALIDADE} dias`)
  return partes.join(' · ')
}
