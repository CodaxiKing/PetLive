/**
 * Obesidade ligada a Peso e Passeios: junta o que já foi registrado nas
 * outras telas ao acompanhamento, sem pedir o mesmo dado duas vezes e sem
 * dizer qual seria o peso certo. Arquivo sem rede.
 */
import { diaDoInstante, formatarNumero, type RegistroCondicao } from './condicoesRegras'
import { diaMes, somarDiasIso } from './diarioRegras'

export type PesoDoDia = { peso: number; medido_em: string }
type PasseioConcluido = { petId: string; status: string; inicio: number; duracaoMs: number }

/** Minutos de passeio concluído por dia local em que o passeio começou. */
export function minutosPorDia(passeios: PasseioConcluido[], petId: string): Map<string, number> {
  const ms = new Map<string, number>()
  for (const p of passeios) {
    if (p.petId !== petId || p.status !== 'concluido' || !(p.duracaoMs > 0)) continue
    const dia = diaDoInstante(new Date(p.inicio).toISOString())
    ms.set(dia, (ms.get(dia) ?? 0) + p.duracaoMs)
  }
  return new Map([...ms].map(([dia, total]) => [dia, Math.round(total / 60_000)] as const).filter(([, min]) => min > 0))
}

const numeroDe = (r: RegistroCondicao, chave: string) => (typeof r.dados[chave] === 'number' ? (r.dados[chave] as number) : null)

/**
 * Registros para os gráficos: nos dias sem peso ou atividade anotados na
 * condição entra o que veio de Peso e de Passeios. O que foi anotado na
 * condição vale mais, para não somar o mesmo passeio duas vezes.
 */
export function registrosParaGrafico(registros: RegistroCondicao[], pesos: PesoDoDia[], minutos: Map<string, number>): RegistroCondicao[] {
  const diasCom = (chave: string) => new Set(registros.filter((r) => numeroDe(r, chave) != null).map((r) => diaDoInstante(r.registrado_em)))
  const comPeso = diasCom('peso')
  const comAtividade = diasCom('atividade')
  const extra = (dia: string, chave: string, valor: number): RegistroCondicao => ({
    id: `${chave}-${dia}`,
    condicao_id: '',
    pet_id: '',
    registrado_em: new Date(`${dia}T12:00:00`).toISOString(),
    dados: { [chave]: valor },
    observacao: null,
    foto_path: null,
  })
  return [
    ...registros,
    ...pesos.filter((p) => !comPeso.has(p.medido_em)).map((p) => extra(p.medido_em, 'peso', p.peso)),
    ...[...minutos].filter(([dia]) => !comAtividade.has(dia)).map(([dia, min]) => extra(dia, 'atividade', min)),
  ]
}

/** Um peso por dia, do mais antigo para o mais novo. */
export function serieDePeso(registros: RegistroCondicao[], pesos: PesoDoDia[]): PesoDoDia[] {
  const porDia = new Map(pesos.map((p) => [p.medido_em, p.peso] as const))
  for (const r of [...registros].sort((a, b) => a.registrado_em.localeCompare(b.registrado_em))) {
    const peso = numeroDe(r, 'peso')
    if (peso != null) porDia.set(diaDoInstante(r.registrado_em), peso)
  }
  return [...porDia].map(([medido_em, peso]) => ({ medido_em, peso })).sort((a, b) => a.medido_em.localeCompare(b.medido_em))
}

const comAno = (iso: string, hoje: string) => (iso.slice(0, 4) === hoje.slice(0, 4) ? diaMes(iso) : `${diaMes(iso)}/${iso.slice(0, 4)}`)

/** Peso atual e a mudança desde o primeiro registro dos últimos 180 dias, só com números. */
export function resumoPeso(serie: PesoDoDia[], hoje: string): { atual: string; mudanca: string | null } | null {
  const ultimo = serie.at(-1)
  if (!ultimo) return null
  const atual = `${formatarNumero(ultimo.peso)} kg em ${comAno(ultimo.medido_em, hoje)}`
  const base = serie.find((p) => p.medido_em >= somarDiasIso(hoje, -180))
  if (!base || base.medido_em === ultimo.medido_em) return { atual, mudanca: null }
  const delta = Math.round((ultimo.peso - base.peso) * 10) / 10
  const desde = `desde ${comAno(base.medido_em, hoje)} (${formatarNumero(base.peso)} kg)`
  return { atual, mudanca: delta === 0 ? `Sem mudança ${desde}` : `${formatarNumero(Math.abs(delta))} kg a ${delta > 0 ? 'mais' : 'menos'} ${desde}` }
}

/** "3 dias com passeio em 30 dias, 95 min no total". */
export function resumoPasseios(minutos: Map<string, number>, hoje: string, dias: number): string {
  const inicio = somarDiasIso(hoje, -(dias - 1))
  const doPeriodo = [...minutos].filter(([dia]) => dia >= inicio && dia <= hoje)
  if (doPeriodo.length === 0) return `Nenhum passeio gravado em ${dias} dias`
  const total = doPeriodo.reduce((s, [, min]) => s + min, 0)
  return `${doPeriodo.length} ${doPeriodo.length === 1 ? 'dia' : 'dias'} com passeio em ${dias} dias, ${total} min no total`
}
