/**
 * Estoque de ração e troca de ração (transição alimentar).
 * O app faz contas com o que o tutor informou: quanto tem em casa e quanto
 * o plano serve por dia. Não calcula porção nem indica a troca.
 * Arquivo sem Supabase nem React Native.
 */
import { doPet } from '../pets/artigo'
import type { RefeicaoPlano } from './regras'

const p2 = (n: number) => String(n).padStart(2, '0')

/** Soma `dias` a um dia 'YYYY-MM-DD'. */
export function somarDias(dia: string, dias: number): string {
  const [a, m, d] = dia.split('-').map(Number)
  const data = new Date(Date.UTC(a!, m! - 1, d! + dias))
  return `${data.getUTCFullYear()}-${p2(data.getUTCMonth() + 1)}-${p2(data.getUTCDate())}`
}

function diasEntre(de: string, ate: string): number {
  const [a1, m1, d1] = de.split('-').map(Number)
  const [a2, m2, d2] = ate.split('-').map(Number)
  return Math.round((Date.UTC(a2!, m2! - 1, d2!) - Date.UTC(a1!, m1! - 1, d1!)) / 86_400_000)
}

/** '2026-12-15' -> '15/12'. */
export function diaCurto(dia: string): string {
  const [, m, d] = dia.split('-')
  return `${d}/${m}`
}

/** 10100 -> "10,1 kg"; 800 -> "800 g". */
export function formatarPeso(gramas: number): string {
  if (gramas < 1000) return `${Math.round(gramas)} g`
  return `${String(Math.round(gramas / 10) / 100).replace('.', ',')} kg`
}

/**
 * Gramas por dia que o plano serve de um alimento. Null quando não dá para
 * saber: o alimento não está no plano, ou alguma refeição dele está em
 * outra unidade (xícara, sachê), que o app não converte para gramas.
 */
export function consumoDiarioG(plano: Pick<RefeicaoPlano, 'alimento_id' | 'quantidade' | 'unidade' | 'ativo'>[], alimentoId: string): number | null {
  const refeicoes = plano.filter((r) => r.ativo && r.alimento_id === alimentoId)
  if (refeicoes.length === 0 || refeicoes.some((r) => r.unidade !== 'g')) return null
  return refeicoes.reduce((soma, r) => soma + r.quantidade, 0)
}

export const DIAS_AVISO_ESTOQUE = 7

export type PrevisaoRacao = {
  /** Dias inteiros que o estoque ainda cobre, contando hoje. */
  dias: number
  /** Último dia coberto pelo estoque; null quando já acabou. */
  ate: string | null
  baixo: boolean
}

/** Previsão de término. Null sem estoque informado ou sem consumo conhecido. */
export function previsaoRacao(estoqueG: number | null, consumoG: number | null, hoje: string): PrevisaoRacao | null {
  if (estoqueG == null || consumoG == null || consumoG <= 0) return null
  const dias = Math.floor(estoqueG / consumoG)
  return { dias, ate: dias > 0 ? somarDias(hoje, dias - 1) : null, baixo: dias <= DIAS_AVISO_ESTOQUE }
}

/** "Dá para 12 dias, até 26/12", "Dá só para hoje", "Não dá para a refeição de hoje". */
export function textoPrevisaoRacao(p: PrevisaoRacao): string {
  if (p.dias <= 0) return 'Não dá para as refeições de hoje'
  if (p.dias === 1) return 'Dá só para hoje'
  return `Dá para ${p.dias} dias, até ${diaCurto(p.ate!)}`
}

/* ---------- Troca de ração ---------- */

export const DURACOES_TRANSICAO = [5, 7, 10, 14] as const
export const ADAPTACAO = [
  { valor: 'bem', rotulo: 'Adaptou bem' },
  { valor: 'parcial', rotulo: 'Adaptou em parte' },
  { valor: 'mal', rotulo: 'Não se adaptou' },
] as const
export type Adaptacao = (typeof ADAPTACAO)[number]['valor']
export const rotuloAdaptacao = (valor: string | null) => ADAPTACAO.find((a) => a.valor === valor)?.rotulo ?? null

/** Linha de public.transicoes_alimentares. */
export type Transicao = {
  id: string
  pet_id: string
  de_alimento_id: string | null
  para_alimento_id: string | null
  de_nome: string
  para_nome: string
  /** 'YYYY-MM-DD'. */
  inicio: string
  dias: number
  status: 'em_andamento' | 'concluida' | 'interrompida'
  encerrada_em: string | null
  adaptacao: string | null
  observacao: string | null
  reminder_ids: string[]
}

export type FaseTransicao = {
  /** Parte da ração nova, em %: 25, 50, 75 ou 100. */
  nova: number
  inicio: string
  fim: string
}

/**
 * Cronograma em quatro fases (25%, 50%, 75% e 100% da ração nova), o
 * mesmo das tabelas de embalagem. As três primeiras dividem os dias antes
 * do último; a ração nova sozinha começa no último dia.
 */
export function fasesDaTransicao(inicio: string, dias: number): FaseTransicao[] {
  const base = Math.floor((dias - 1) / 3)
  const resto = (dias - 1) % 3
  const fases: FaseTransicao[] = []
  let cursor = 0
  ;[25, 50, 75].forEach((nova, i) => {
    const tamanho = base + (i < resto ? 1 : 0)
    if (tamanho > 0) fases.push({ nova, inicio: somarDias(inicio, cursor), fim: somarDias(inicio, cursor + tamanho - 1) })
    cursor += tamanho
  })
  fases.push({ nova: 100, inicio: somarDias(inicio, cursor), fim: somarDias(inicio, cursor) })
  return fases
}

/** "75% da atual + 25% da nova" ou "Só a ração nova". */
export function textoFase(nova: number): string {
  return nova >= 100 ? 'Só a ração nova' : `${100 - nova}% da atual + ${nova}% da nova`
}

export type SituacaoTransicao =
  | { quando: 'antes'; faltam: number }
  | { quando: 'durante'; dia: number; fase: FaseTransicao }
  | { quando: 'depois' }

/** Onde a troca está no dia `hoje`. */
export function situacaoDaTransicao(t: Pick<Transicao, 'inicio' | 'dias'>, hoje: string): SituacaoTransicao {
  const decorrido = diasEntre(t.inicio, hoje)
  if (decorrido < 0) return { quando: 'antes', faltam: -decorrido }
  if (decorrido >= t.dias) return { quando: 'depois' }
  const fase = fasesDaTransicao(t.inicio, t.dias).find((f) => f.inicio <= hoje && hoje <= f.fim)!
  return { quando: 'durante', dia: decorrido + 1, fase }
}

/** "5/12 a 6/12" ou "7/12". */
export function periodoFase(f: FaseTransicao): string {
  return f.inicio === f.fim ? diaCurto(f.inicio) : `${diaCurto(f.inicio)} a ${diaCurto(f.fim)}`
}

/** Lembretes da troca: um no começo de cada fase que ainda não passou. */
export function lembretesDaTransicao(t: Pick<Transicao, 'inicio' | 'dias' | 'para_nome'>, pet: { nome: string; sexo?: string | null }, hoje: string, horario = '08:00'): { titulo: string; proxima_em: string }[] {
  return fasesDaTransicao(t.inicio, t.dias)
    .filter((f) => f.inicio >= hoje)
    .map((f) => ({
      titulo: `Troca de ração ${doPet(pet)}: ${f.nova >= 100 ? `só ${t.para_nome}` : `${f.nova}% de ${t.para_nome}`}`.slice(0, 120),
      proxima_em: `${f.inicio}T${horario}:00`,
    }))
}

export type TransicaoForm = { deId: string | null; paraId: string | null; dias: number; inicio: string }

/** Confere o começo de uma troca. `inicio` e `hoje` em 'YYYY-MM-DD'. */
export function montarTransicao(f: TransicaoForm, hoje: string, emAndamento: boolean): { erro: string } | { ok: true } {
  if (emAndamento) return { erro: 'Já existe uma troca de ração em andamento. Encerre a atual antes de começar outra.' }
  if (!f.deId) return { erro: 'Escolha a ração atual.' }
  if (!f.paraId) return { erro: 'Escolha a ração nova.' }
  if (f.deId === f.paraId) return { erro: 'A ração nova precisa ser diferente da atual.' }
  if (!(DURACOES_TRANSICAO as readonly number[]).includes(f.dias)) return { erro: 'Escolha a duração da troca.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.inicio)) return { erro: 'Digite a data de início no formato dd/mm/aaaa.' }
  const distancia = diasEntre(hoje, f.inicio)
  if (distancia < -f.dias + 1) return { erro: 'Esta troca já teria terminado. Escolha uma data de início mais recente.' }
  if (distancia > 60) return { erro: 'A data de início pode ser de até 60 dias à frente.' }
  return { ok: true }
}

export const AVISO_TRANSICAO =
  'O cronograma segue a divisão em quatro etapas que costuma vir nas embalagens. Ele é um ponto de partida: o veterinário pode orientar outro ritmo. Vômito, diarreia ou recusa de comida durante a troca pedem contato com o veterinário.'
