import { supabase } from '../lib/supabase'
import { descartar, guardarNaFila, itensDoTipo, semRedeNoErro } from '../offline/fila'

export type RegistroPeso = {
  id: string
  peso: number
  medido_em: string
  /** Quem registrou (guarda compartilhada). */
  criado_por?: string | null
  /** Registrado sem internet: ainda não chegou ao servidor. */
  pendente?: boolean
}

/** '28,5' ou '28.5' -> 28.5. Null se inválido (fora de 0,1–299,9). */
export function kgParaNumero(bruto: string): number | null {
  const texto = bruto.trim().replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(texto)) return null
  const valor = Number(texto)
  if (!(valor > 0) || valor >= 300) return null
  return Math.round(valor * 100) / 100
}

/** 28.5 -> '28,5' (formato pt-BR com vírgula). */
export function formatarKg(valor: number): string {
  return valor.toFixed(1).replace('.', ',')
}

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

/**
 * Barras do gráfico (lista em ordem cronológica): a última pesagem de cada
 * um dos 6 meses mais recentes com registro. Se tudo foi no mesmo mês, as 6
 * últimas pesagens, com o dia.
 */
export function barrasDePeso(registros: RegistroPeso[]): { titulo: string; itens: { id: string; valor: number; texto: string; rotulo: string }[] } {
  const porMes = new Map(registros.map((r) => [r.medido_em.slice(0, 7), r]))
  const mensal = porMes.size > 1
  const escolhidos = (mensal ? [...porMes.values()] : registros).slice(-6)
  return {
    titulo: mensal ? 'Peso por mês (kg)' : 'Últimas pesagens (kg)',
    itens: escolhidos.map((r) => {
      const [, mes, dia] = r.medido_em.split('-')
      return { id: r.id, valor: r.peso, texto: formatarKg(r.peso), rotulo: mensal ? MESES[Number(mes) - 1] ?? '' : `${dia}/${mes}` }
    }),
  }
}

/** 'YYYY-MM-DD' de hoje no fuso local (evita o UTC do toISOString). */
export function hojeIso(): string {
  const hoje = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${hoje.getFullYear()}-${p(hoje.getMonth() + 1)}-${p(hoje.getDate())}`
}

async function pesosDoServidor(petId: string): Promise<RegistroPeso[]> {
  const { data, error } = await supabase
    .from('weights')
    .select('id, peso, medido_em, criado_por').retry(false)
    .eq('pet_id', petId)
    .order('medido_em', { ascending: true })

  if (error) throw new Error(error.message)
  return ((data ?? []) as { id: string; peso: number | string; medido_em: string; criado_por: string | null }[]).map((r) => ({
    id: r.id,
    peso: Number(r.peso),
    medido_em: r.medido_em,
    criado_por: r.criado_por,
  }))
}

/** Junta o que espera envio: o peso guardado no aparelho vale sobre o do mesmo dia. */
export function comPesosPendentes(doServidor: RegistroPeso[], pendentes: { kg: number; dia: string }[]): RegistroPeso[] {
  const dias = new Set(pendentes.map((p) => p.dia))
  return [
    ...doServidor.filter((r) => !dias.has(r.medido_em)),
    ...pendentes.map((p) => ({ id: `pendente-${p.dia}`, peso: p.kg, medido_em: p.dia, pendente: true })),
  ].sort((a, b) => a.medido_em.localeCompare(b.medido_em))
}

/** Registros do pet em ordem cronológica, com os que ainda esperam a internet. */
export async function carregarPesos(petId: string): Promise<RegistroPeso[]> {
  const [servidor, fila] = await Promise.allSettled([pesosDoServidor(petId), itensDoTipo('peso')])
  const pendentes = fila.status === 'fulfilled' ? fila.value.map((i) => i.dados).filter((d) => d.petId === petId) : []
  if (servidor.status === 'rejected' && !(pendentes.length && semRedeNoErro(servidor.reason))) throw servidor.reason
  return comPesosPendentes(servidor.status === 'fulfilled' ? servidor.value : [], pendentes)
}

/** Salva o peso de hoje. Sem internet, fica no aparelho e vai quando a conexão voltar. */
export async function registrarPeso(petId: string, kg: number): Promise<void> {
  const dia = hojeIso()
  const chave = `${petId}:${dia}`
  try {
    await gravarPeso(petId, kg, dia)
  } catch (e) {
    const erro = new Error((e as { message?: string }).message ?? '')
    if (!semRedeNoErro(erro)) throw erro
    return guardarNaFila('peso', chave, { petId, kg, dia })
  }
  // Um peso de hoje que ainda esperava envio perdeu a vez.
  await descartar((i) => i.tipo === 'peso' && i.chave === chave)
}

/**
 * Grava o peso de um dia no servidor: atualiza o registro do dia se já
 * existir, insere se não, e mantém pets.peso_atual em dia (exibido no resumo
 * e na ficha), a menos que já haja pesagem mais nova.
 */
export async function gravarPeso(petId: string, kg: number, dia: string): Promise<void> {
  const { data: existente, error: erroLeitura } = await supabase
    .from('weights')
    .select('id').retry(false)
    .eq('pet_id', petId)
    .eq('medido_em', dia)
    .limit(1)

  if (erroLeitura) throw erroLeitura

  const registroHoje = (existente ?? [])[0] as { id: string } | undefined
  const gravacao = registroHoje
    ? supabase.from('weights').update({ peso: kg }).eq('id', registroHoje.id)
    : supabase.from('weights').insert({ pet_id: petId, peso: kg, medido_em: dia })

  const { error: erroSalvar } = await gravacao
  if (erroSalvar) throw erroSalvar

  if (dia < hojeIso()) {
    const { data: maisNovo, error: erroNovo } = await supabase.from('weights').select('id').retry(false).eq('pet_id', petId).gt('medido_em', dia).limit(1)
    if (erroNovo) throw erroNovo
    if (maisNovo?.length) return
  }
  const { error: erroPet } = await supabase.from('pets').update({ peso_atual: kg }).eq('id', petId)
  if (erroPet) throw erroPet
}

/**
 * Variação nos últimos 6 meses: diferença entre o registro atual e o mais
 * antigo do período. Null quando não há base para comparar.
 */
export function variacaoSeisMeses(
  registros: RegistroPeso[],
): { delta: number; texto: string } | null {
  if (registros.length < 2) return null

  const atual = registros[registros.length - 1]
  const corte = new Date()
  corte.setMonth(corte.getMonth() - 6)
  const p = (n: number) => String(n).padStart(2, '0')
  const corteIso = `${corte.getFullYear()}-${p(corte.getMonth() + 1)}-${p(corte.getDate())}`

  const base = registros.find((r) => r.medido_em >= corteIso)
  if (!base || base.id === atual.id) return null

  const delta = Math.round((atual.peso - base.peso) * 10) / 10
  const sinal = delta > 0 ? '+' : delta < 0 ? '-' : 'sem variação '
  const valor = formatarKg(Math.abs(delta))
  const texto = delta === 0 ? `sem variação em 6 meses` : `${sinal}${valor} kg em 6 meses`
  return { delta, texto }
}
