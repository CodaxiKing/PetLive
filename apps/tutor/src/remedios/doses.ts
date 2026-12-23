import { estaOffline } from '../lib/cacheOffline'
import { supabase } from '../lib/supabase'
import { guardarNaFila, itensDoTipo, semRedeNoErro, type DadosFila } from '../offline/fila'
import type { Remedio } from './types'

export type DoseHoje = {
  id: string
  medication_id: string
  /** ISO do horário previsto (instante UTC). */
  prevista_para: string
  confirmada_em: string | null
  pulada: boolean
}

/** 'YYYY-MM-DD' de hoje no fuso local. */
export function hojeIso(): string {
  const hoje = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${hoje.getFullYear()}-${p(hoje.getMonth() + 1)}-${p(hoje.getDate())}`
}

/** Instante UTC (ISO) de um horário de um dia 'YYYY-MM-DD' no fuso local. */
function instanteLocal(dataIso: string, hhmm: string): string {
  const [a, m, d] = dataIso.split('-').map(Number)
  const [h, min] = hhmm.split(':').map(Number)
  return new Date(a, m - 1, d, h, min, 0, 0).toISOString()
}

/** O remédio está em tratamento hoje (início passou e não acabou). */
export function emTratamentoHoje(remedio: Remedio): boolean {
  const hoje = hojeIso()
  return remedio.inicio <= hoje && (remedio.fim == null || remedio.fim >= hoje)
}

/** Tratamento já terminou (fim no passado) ou foi encerrado. */
export function concluido(remedio: Remedio): boolean {
  return !remedio.ativo || (remedio.fim != null && remedio.fim < hojeIso())
}

/** Dia atual do tratamento (1-based) e total de dias, quando houver fim. */
export function progressoDias(remedio: Remedio): { dia: number; total: number | null } {
  const [ai, mi, di] = remedio.inicio.split('-').map(Number)
  const inicio = new Date(ai, mi - 1, di)
  inicio.setHours(0, 0, 0, 0)
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  const dia = Math.max(1, Math.round((hoje.getTime() - inicio.getTime()) / 86_400_000) + 1)

  if (!remedio.fim) return { dia, total: null }
  const [af, mf, df] = remedio.fim.split('-').map(Number)
  const fim = new Date(af, mf - 1, df)
  fim.setHours(0, 0, 0, 0)
  const total = Math.max(1, Math.round((fim.getTime() - inicio.getTime()) / 86_400_000) + 1)
  return { dia, total }
}

/** As doses que os horários dos remédios pedem para hoje. */
function dosesPrevistasHoje(remedios: Remedio[]): { medication_id: string; prevista_para: string }[] {
  const hoje = hojeIso()
  return remedios
    .filter((r) => r.ativo && emTratamentoHoje(r))
    .flatMap((r) => r.horarios.map((h) => ({ medication_id: r.id, prevista_para: instanteLocal(hoje, h) })))
}

/**
 * Garante as linhas de dose de hoje de cada remédio ativo (idempotente:
 * a unique constraint medication_id + prevista_para ignora duplicatas).
 */
export async function garantirDosesHoje(remedios: Remedio[]): Promise<void> {
  const linhas = dosesPrevistasHoje(remedios)

  if (linhas.length === 0) return

  const { error } = await supabase
    .from('medication_doses')
    .upsert(linhas, { onConflict: 'medication_id,prevista_para', ignoreDuplicates: true })

  if (error) throw new Error(error.message)
}

/** Prefixo do id de uma dose que ainda não existe no servidor (dia aberto sem internet). */
const DOSE_LOCAL = 'local-'
const chaveDose = (medicationId: string, previstaPara: string) => `${medicationId}@${Date.parse(previstaPara)}`

/** Completa as doses do dia com as que só o aparelho conhece e marca as dadas sem internet. */
export function juntarDoses(
  doServidor: DoseHoje[],
  previstas: { medication_id: string; prevista_para: string }[],
  dadas: { medicationId: string; previstaPara: string; dadaEm: string }[],
): DoseHoje[] {
  const conhecidas = new Set(doServidor.map((d) => chaveDose(d.medication_id, d.prevista_para)))
  const quando = new Map(dadas.map((d) => [chaveDose(d.medicationId, d.previstaPara), d.dadaEm]))
  const novas = previstas
    .filter((p) => !conhecidas.has(chaveDose(p.medication_id, p.prevista_para)))
    .map((p) => ({ ...p, id: DOSE_LOCAL + chaveDose(p.medication_id, p.prevista_para), confirmada_em: null, pulada: false }))
  return [...doServidor, ...novas]
    .map((d) => ({ ...d, confirmada_em: d.confirmada_em ?? quando.get(chaveDose(d.medication_id, d.prevista_para)) ?? null }))
    .sort((a, b) => Date.parse(a.prevista_para) - Date.parse(b.prevista_para))
}

/** Doses de hoje dos remédios informados, em ordem de horário. Sem internet, monta pelos horários. */
export async function carregarDosesHoje(remedios: Remedio[]): Promise<DoseHoje[]> {
  if (remedios.length === 0) return []
  const [servidor, fila] = await Promise.allSettled([dosesDoServidor(remedios.map((r) => r.id)), itensDoTipo('dose')])
  if (servidor.status === 'rejected' && !semRedeNoErro(servidor.reason)) throw servidor.reason
  const semServidor = servidor.status === 'rejected' || estaOffline()
  return juntarDoses(
    servidor.status === 'fulfilled' ? servidor.value : [],
    semServidor ? dosesPrevistasHoje(remedios) : [],
    fila.status === 'fulfilled' ? fila.value.map((i) => i.dados) : [],
  )
}

async function dosesDoServidor(medicationIds: string[]): Promise<DoseHoje[]> {
  const hoje = hojeIso()
  const inicio = instanteLocal(hoje, '00:00')
  const fim = instanteLocal(
    (() => {
      const d = new Date()
      d.setDate(d.getDate() + 1)
      const p = (n: number) => String(n).padStart(2, '0')
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    })(),
    '00:00',
  )

  const { data, error } = await supabase
    .from('medication_doses')
    .select('id, medication_id, prevista_para, confirmada_em, pulada').retry(false)
    .in('medication_id', medicationIds)
    .gte('prevista_para', inicio)
    .lt('prevista_para', fim)
    .order('prevista_para', { ascending: true })

  if (error) throw new Error(error.message)
  return (data ?? []) as DoseHoje[]
}

/** Guarda no aparelho uma dose dada sem internet. A primeira marcação vale. */
export function guardarDose(dados: DadosFila['dose']): Promise<void> {
  return guardarNaFila('dose', chaveDose(dados.medicationId, dados.previstaPara), dados, (anterior) => anterior)
}

/**
 * Leva ao servidor uma dose dada antes, com o horário em que foi dada. Se
 * outra pessoa já tinha marcado a mesma dose, vale a marcação dela.
 */
export async function enviarDose({ medicationId, previstaPara, dadaEm, origem }: DadosFila['dose']): Promise<void> {
  const linha = { medication_id: medicationId, prevista_para: previstaPara }
  const { error } = await supabase
    .from('medication_doses')
    .upsert([linha], { onConflict: 'medication_id,prevista_para', ignoreDuplicates: true })
  if (error) throw error
  const { error: erroMarcar } = await supabase
    .from('medication_doses')
    .update({ confirmada_em: dadaEm, origem })
    .eq('medication_id', medicationId)
    .eq('prevista_para', previstaPara)
    .is('confirmada_em', null)
  if (erroMarcar) throw erroMarcar
}

/** Marca a dose como dada agora. Sem internet, fica no aparelho e vai quando a conexão voltar. */
export async function confirmarDose(dose: Pick<DoseHoje, 'id' | 'medication_id' | 'prevista_para'>): Promise<void> {
  const dadaEm = new Date().toISOString()
  const dados: DadosFila['dose'] = { medicationId: dose.medication_id, previstaPara: dose.prevista_para, dadaEm, origem: 'app' }
  try {
    if (dose.id.startsWith(DOSE_LOCAL)) await enviarDose(dados)
    else {
      const { error } = await supabase.from('medication_doses').update({ confirmada_em: dadaEm, origem: 'app' }).eq('id', dose.id)
      if (error) throw error
    }
  } catch (e) {
    const erro = new Error((e as { message?: string }).message ?? '')
    if (!semRedeNoErro(erro)) throw erro
    await guardarDose(dados)
  }
  // Widget da tela inicial passa para a próxima dose.
  void import('../widget/tarefaWidget').then((w) => w.atualizarWidget()).catch(() => undefined)
}

/** '2026-10-20T11:00:00+00:00' -> '11:00'. */
export function horaDaDose(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}`
}
