import type { Categoria } from './categorias'

/**
 * Despesas recorrentes: modelos de gasto que se repete (plano de saúde, ração
 * do mês, creche). Só registro: nada é lançado sozinho. As regras daqui são
 * puras e espelham a função `lancar_despesa_recorrente` do banco.
 */
export type IntervaloMeses = 1 | 2 | 3 | 6 | 12

export type Recorrente = {
  id: string
  pet_id: string | null
  categoria: Categoria
  valor_centavos: number
  descricao: string
  intervalo_meses: IntervaloMeses
  dia: number
  proxima_em: string
}

export type RecorrenteForm = Omit<Recorrente, 'id'>

export const INTERVALOS: { valor: IntervaloMeses; rotulo: string; curto: string }[] = [
  { valor: 1, rotulo: 'Todo mês', curto: 'mensal' },
  { valor: 2, rotulo: 'A cada 2 meses', curto: 'bimestral' },
  { valor: 3, rotulo: 'A cada 3 meses', curto: 'trimestral' },
  { valor: 6, rotulo: 'A cada 6 meses', curto: 'semestral' },
  { valor: 12, rotulo: 'Todo ano', curto: 'anual' },
]

export const ROTULO_INTERVALO = Object.fromEntries(INTERVALOS.map((i) => [i.valor, i.curto])) as Record<IntervaloMeses, string>

/** Quantos meses a previsão mostra. */
export const MESES_DE_PREVISAO = 6

const dois = (n: number) => String(n).padStart(2, '0')

/** "2026-11" deslocado n meses. */
export function somarMes(chave: string, n: number): string {
  const [a, m] = chave.split('-').map(Number)
  const total = a * 12 + (m - 1) + n
  return `${Math.floor(total / 12)}-${dois((total % 12) + 1)}`
}

function ultimoDia(chaveMes: string): number {
  const [a, m] = chaveMes.split('-').map(Number)
  return new Date(Date.UTC(a, m, 0)).getUTCDate()
}

/** O vencimento dentro de um mês: o dia desejado ou, em mês curto, o último. */
export function vencimentoNoMes(chaveMes: string, dia: number): string {
  return `${chaveMes}-${dois(Math.min(dia, ultimoDia(chaveMes)))}`
}

/** Vencimento seguinte ao atual, sem escorregar de 31 para 28 para sempre. */
export function proximoVencimento(proximaEm: string, intervalo: number, dia: number): string {
  return vencimentoNoMes(somarMes(proximaEm.slice(0, 7), intervalo), dia)
}

export type SituacaoRecorrente = 'atrasada' | 'hoje' | 'futura'

export function situacaoRecorrente(proximaEm: string, hoje: string): SituacaoRecorrente {
  return proximaEm < hoje ? 'atrasada' : proximaEm === hoje ? 'hoje' : 'futura'
}

/** "Venceu em 05/12", "Vence hoje" ou "Vence em 05/01". */
export function textoVencimento(proximaEm: string, hoje: string): string {
  const quando = `${proximaEm.slice(8, 10)}/${proximaEm.slice(5, 7)}${proximaEm.slice(0, 4) === hoje.slice(0, 4) ? '' : `/${proximaEm.slice(0, 4)}`}`
  const s = situacaoRecorrente(proximaEm, hoje)
  return s === 'atrasada' ? `Venceu em ${quando}` : s === 'hoje' ? 'Vence hoje' : `Vence em ${quando}`
}

export type MesPrevisto = { mes: string; total_centavos: number; itens: { id: string; descricao: string; valor_centavos: number; data: string }[] }

/**
 * Previsão dos próximos meses a partir de `mesInicial` (inclusive). Entram os
 * vencimentos que caem em cada mês; o que já venceu antes do mês inicial fica
 * de fora da previsão (a tela mostra como atrasado).
 */
export function preverMeses(recorrentes: Recorrente[], mesInicial: string, meses = MESES_DE_PREVISAO, petId: string | null = null): MesPrevisto[] {
  const previsao: MesPrevisto[] = Array.from({ length: meses }, (_, i) => ({ mes: somarMes(mesInicial, i), total_centavos: 0, itens: [] }))
  const fim = somarMes(mesInicial, meses)
  for (const r of recorrentes) {
    if (petId && r.pet_id !== null && r.pet_id !== petId) continue
    let data = r.proxima_em
    // Trava de segurança: no máximo um vencimento por mês e por recorrente.
    for (let voltas = 0; voltas < 600 && data.slice(0, 7) < fim; voltas += 1) {
      const mes = data.slice(0, 7)
      if (mes >= mesInicial) {
        const alvo = previsao.find((p) => p.mes === mes)
        if (alvo) {
          alvo.total_centavos += r.valor_centavos
          alvo.itens.push({ id: r.id, descricao: r.descricao, valor_centavos: r.valor_centavos, data })
        }
      }
      data = proximoVencimento(data, r.intervalo_meses, r.dia)
    }
  }
  for (const p of previsao) p.itens.sort((a, b) => a.data.localeCompare(b.data) || a.descricao.localeCompare(b.descricao))
  return previsao
}

/** Quanto as recorrentes pesam por mês, em média (anual dividido por 12 etc.). */
export function mediaMensal(recorrentes: Recorrente[], petId: string | null = null): number {
  return Math.round(
    recorrentes
      .filter((r) => !petId || r.pet_id === null || r.pet_id === petId)
      .reduce((s, r) => s + r.valor_centavos / r.intervalo_meses, 0),
  )
}

/** Atrasadas primeiro, depois por vencimento. */
export function ordenarRecorrentes(recorrentes: Recorrente[]): Recorrente[] {
  return [...recorrentes].sort((a, b) => a.proxima_em.localeCompare(b.proxima_em) || a.descricao.localeCompare(b.descricao))
}

export function validarRecorrente(f: { descricao: string; valor_centavos: number; proxima_em: string | null }): string | null {
  const descricao = f.descricao.trim()
  if (!descricao) return 'Dê um nome para a despesa (ex.: plano de saúde).'
  if (descricao.length > 80) return 'O nome pode ter até 80 letras.'
  if (!Number.isSafeInteger(f.valor_centavos) || f.valor_centavos <= 0) return 'Informe o valor.'
  if (f.valor_centavos > 100000000) return 'Valor alto demais.'
  if (!f.proxima_em) return 'Informe a data do próximo vencimento (DD/MM/AAAA).'
  return null
}
