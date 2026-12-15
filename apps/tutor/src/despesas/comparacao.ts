import { CATEGORIAS, type Categoria } from './categorias'
import type { Despesa } from './despesas'
import { somarMes } from './recorrentes'

/**
 * Comparação de gastos entre dois períodos iguais e vizinhos: os últimos N
 * meses contra os N meses anteriores. Regras puras, sem rede.
 */
export const PERIODOS: { meses: number; rotulo: string }[] = [
  { meses: 1, rotulo: '1 mês' },
  { meses: 3, rotulo: '3 meses' },
  { meses: 6, rotulo: '6 meses' },
]

/** Meses de histórico necessários para a maior comparação. */
export const MESES_PARA_COMPARAR = 12

export type Periodo = { inicio: string; fim: string }

/** Período de N meses que termina em `fimMes` ("2026-12"), inclusive. */
export function periodoAte(fimMes: string, meses: number): Periodo {
  return { inicio: somarMes(fimMes, -(meses - 1)), fim: fimMes }
}

const NOMES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const nomeMes = (chave: string) => `${NOMES[Number(chave.slice(5, 7)) - 1]}/${chave.slice(2, 4)}`

/** "dez/26" ou "out/26 a dez/26". */
export function rotuloPeriodo(p: Periodo): string {
  return p.inicio === p.fim ? nomeMes(p.fim) : `${nomeMes(p.inicio)} a ${nomeMes(p.fim)}`
}

export type LinhaCategoria = { categoria: Categoria; rotulo: string; cor: string; atual: number; anterior: number; diferenca: number }
export type Comparacao = {
  atual: Periodo
  anterior: Periodo
  totalAtual: number
  totalAnterior: number
  diferenca: number
  /** Null quando o período anterior não tem gasto (não há porcentagem). */
  variacaoPct: number | null
  categorias: LinhaCategoria[]
}

type Gasto = Pick<Despesa, 'data' | 'categoria' | 'valor_centavos' | 'pet_id'>

/** A despesa de "todos os pets" entra no filtro de qualquer pet. */
export function compararPeriodos(despesas: Gasto[], fimMes: string, meses: number, petId: string | null = null): Comparacao {
  const atual = periodoAte(fimMes, meses)
  const anterior = periodoAte(somarMes(atual.inicio, -1), meses)
  const somas = new Map<Categoria, { atual: number; anterior: number }>()
  let totalAtual = 0
  let totalAnterior = 0
  for (const d of despesas) {
    if (petId && d.pet_id !== null && d.pet_id !== petId) continue
    const mes = d.data.slice(0, 7)
    const noAtual = mes >= atual.inicio && mes <= atual.fim
    const noAnterior = mes >= anterior.inicio && mes <= anterior.fim
    if (!noAtual && !noAnterior) continue
    const s = somas.get(d.categoria) ?? { atual: 0, anterior: 0 }
    if (noAtual) { s.atual += d.valor_centavos; totalAtual += d.valor_centavos } else { s.anterior += d.valor_centavos; totalAnterior += d.valor_centavos }
    somas.set(d.categoria, s)
  }
  const categorias = CATEGORIAS.filter((c) => somas.has(c.valor))
    .map((c) => {
      const s = somas.get(c.valor)!
      return { categoria: c.valor, rotulo: c.rotulo, cor: c.cor, atual: s.atual, anterior: s.anterior, diferenca: s.atual - s.anterior }
    })
    .sort((a, b) => Math.abs(b.diferenca) - Math.abs(a.diferenca) || b.atual - a.atual)
  return {
    atual,
    anterior,
    totalAtual,
    totalAnterior,
    diferenca: totalAtual - totalAnterior,
    variacaoPct: totalAnterior > 0 ? Math.round(((totalAtual - totalAnterior) / totalAnterior) * 100) : null,
    categorias,
  }
}

/** Frase curta para o resultado, sem juízo de valor. */
export function textoComparacao(c: Pick<Comparacao, 'totalAtual' | 'totalAnterior' | 'variacaoPct'>): string {
  if (c.totalAtual === 0 && c.totalAnterior === 0) return 'Nada registrado nos dois períodos.'
  if (c.variacaoPct === null) return 'Não há gasto registrado no período anterior para comparar.'
  if (c.variacaoPct === 0) return 'Praticamente igual ao período anterior.'
  return `${Math.abs(c.variacaoPct)}% a ${c.variacaoPct < 0 ? 'menos' : 'mais'} que no período anterior.`
}
