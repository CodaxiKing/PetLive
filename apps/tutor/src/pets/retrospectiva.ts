import { supabase } from '../lib/supabase'
import { formatarTempoPasseio } from '../passeios/historico'
import { repositorioPasseiosLocal } from '../passeios/local'
import type { Passeio } from '../passeios/passeio'
import { conferirConquistas } from './conquistas'
import { urlsFotos } from './linhaDoTempo'

/**
 * Retrospectiva do ano do pet: os números de um ano de cuidado, com uma imagem
 * para compartilhar. Sem ranking e sem comparação com outros tutores. Um ano
 * sem registros vira um estado vazio, nunca zeros em tom de festa.
 *
 * A parte de cima do arquivo é pura (só contas); a busca dos dados fica no fim.
 */

/** Linhas brutas, do jeito que vêm do banco e do aparelho. */
export type LinhasRetrospectiva = {
  /** `vaccinations.aplicada_em` ('AAAA-MM-DD'). */
  vacinas: { aplicada_em: string }[]
  /** `weights` ('AAAA-MM-DD'); o peso pode vir como texto do banco. */
  pesos: { peso: number | string; medido_em: string }[]
  /** `visits.realizada_em` ('AAAA-MM-DD'); data futura é consulta agendada. */
  consultas: { realizada_em: string }[]
  /** `marcos` da linha do tempo. */
  marcos: { id: string; data: string; foto_path: string | null }[]
  /** `medication_doses.confirmada_em` (instante ISO); nulo é dose não dada. */
  doses: { confirmada_em: string | null }[]
  /** Passeios salvos no aparelho (de qualquer pet e em qualquer estado). */
  passeios: Pick<Passeio, 'id' | 'tutorId' | 'petId' | 'status' | 'inicio' | 'fim' | 'distanciaM' | 'duracaoMs'>[]
  /** Conquista -> quando foi conquistada (instante ISO). */
  conquistas: Iterable<readonly [string, string]>
}

export type ResumoRetrospectiva = {
  ano: number
  passeios: { quantidade: number; distanciaM: number; duracaoMs: number }
  vacinas: number
  consultas: number
  doses: number
  pesagens: number
  /** Primeira e última pesagem do ano; nulo com menos de duas pesagens. */
  peso: { inicio: number; fim: number; delta: number } | null
  marcos: number
  /** Caminhos das fotos dos marcos do ano, em ordem de data, sem repetir. */
  fotos: string[]
  /** Códigos das conquistas do ano, da mais antiga para a mais nova. */
  conquistas: string[]
  /** Nada registrado no ano: a tela mostra o estado vazio. */
  vazio: boolean
}

/** Quantas fotos de marcos a retrospectiva mostra. */
export const FOTOS_RETROSPECTIVA = 4

const DATA_CIVIL = /^\d{4}-\d{2}-\d{2}$/

function diaIso(instante: number): string {
  const d = new Date(instante)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Em janeiro o ano mal começou: a retrospectiva padrão é a do ano anterior. */
export function anoPadraoRetrospectiva(agora: number = Date.now()): number {
  const d = new Date(agora)
  return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear()
}

/**
 * Anos que a tela oferece, do mais novo ao mais antigo: do ano atual até o
 * ano em que o pet nasceu ou chegou ao app, no máximo cinco.
 */
export function anosRetrospectiva(pet: { nascimento?: string | null; criado_em?: string | null }, agora: number = Date.now()): number[] {
  const atual = new Date(agora).getFullYear()
  const origens = [pet.nascimento, pet.criado_em].map((v) => Number(String(v ?? '').slice(0, 4))).filter((a) => Number.isInteger(a) && a > 1900 && a <= atual)
  const primeiro = Math.max(atual - 4, origens.length ? Math.min(...origens) : atual)
  return Array.from({ length: atual - primeiro + 1 }, (_, i) => atual - i)
}

/** Ano escolhido na rota (`?ano=2026`), se for um dos oferecidos; senão o padrão. */
export function anoDaRota(valor: string | string[] | undefined, anos: number[], agora: number = Date.now()): number {
  const pedido = Number(Array.isArray(valor) ? valor[0] : valor)
  if (anos.includes(pedido)) return pedido
  const padrao = anoPadraoRetrospectiva(agora)
  return anos.includes(padrao) ? padrao : anos[0] ?? padrao
}

/**
 * Resume o ano do pet. Datas civis ('AAAA-MM-DD') contam pelo ano escrito;
 * instantes (doses, passeios, conquistas) contam pelo ano no horário do
 * aparelho. O que está no futuro (consulta agendada) fica de fora.
 */
export function resumirRetrospectiva(
  linhas: LinhasRetrospectiva,
  ano: number,
  contexto: { petId: string; tutorId: string | null; agora: number },
): ResumoRetrospectiva {
  if (!Number.isInteger(ano)) throw new Error('Informe um ano válido para a retrospectiva.')
  const { petId, tutorId, agora } = contexto
  const hoje = diaIso(agora)
  const noAnoCivil = (data: string | null | undefined): data is string =>
    typeof data === 'string' && DATA_CIVIL.test(data.slice(0, 10)) && Number(data.slice(0, 4)) === ano && data.slice(0, 10) <= hoje
  const noAnoLocal = (instante: number) => Number.isFinite(instante) && instante <= agora && new Date(instante).getFullYear() === ano

  const passeios = { quantidade: 0, distanciaM: 0, duracaoMs: 0 }
  const vistos = new Set<string>()
  for (const p of linhas.passeios) {
    if (p.petId !== petId || p.tutorId !== tutorId || p.status !== 'concluido' || p.fim === null
      || p.fim < p.inicio || !noAnoLocal(p.fim) || vistos.has(p.id)) continue
    vistos.add(p.id)
    passeios.quantidade++
    passeios.distanciaM += Math.max(0, p.distanciaM)
    passeios.duracaoMs += Math.max(0, p.duracaoMs)
  }

  const pesos = linhas.pesos
    .map((r) => ({ peso: Number(r.peso), medido_em: r.medido_em }))
    .filter((r) => noAnoCivil(r.medido_em) && Number.isFinite(r.peso) && r.peso > 0)
    .sort((a, b) => a.medido_em.localeCompare(b.medido_em))
  const primeiro = pesos[0]
  const ultimo = pesos[pesos.length - 1]
  const peso = primeiro && ultimo && primeiro.medido_em !== ultimo.medido_em
    ? { inicio: primeiro.peso, fim: ultimo.peso, delta: Math.round((ultimo.peso - primeiro.peso) * 10) / 10 }
    : null

  const marcos = linhas.marcos.filter((m) => noAnoCivil(m.data)).sort((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id))
  const fotos = [...new Set(marcos.flatMap((m) => (m.foto_path ? [m.foto_path] : [])))]

  const conquistas = [...linhas.conquistas]
    .filter(([, em]) => noAnoLocal(new Date(em).getTime()))
    .sort((a, b) => new Date(a[1]).getTime() - new Date(b[1]).getTime() || a[0].localeCompare(b[0]))
    .map(([codigo]) => codigo)

  const vacinas = linhas.vacinas.filter((v) => noAnoCivil(v.aplicada_em)).length
  const consultas = linhas.consultas.filter((c) => noAnoCivil(c.realizada_em)).length
  const doses = linhas.doses.filter((d) => d.confirmada_em !== null && noAnoLocal(new Date(d.confirmada_em).getTime())).length

  return {
    ano,
    passeios,
    vacinas,
    consultas,
    doses,
    pesagens: pesos.length,
    peso,
    marcos: marcos.length,
    fotos,
    conquistas: [...new Set(conquistas)],
    vazio: passeios.quantidade + vacinas + consultas + doses + pesos.length + marcos.length + conquistas.length === 0,
  }
}

/** 1234 m -> '1,2'. */
export function formatarKmRetrospectiva(metros: number): string {
  return (metros / 1000).toFixed(1).replace('.', ',')
}

/** 12.3 -> '12,3'. */
function kg(valor: number): string {
  return valor.toFixed(1).replace('.', ',')
}

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios)

export type CartaoRetrospectiva = { chave: string; valor: string; rotulo: string }

/** Os cartões da tela, só com o que aconteceu no ano (nada de zero). */
export function cartoesRetrospectiva(r: ResumoRetrospectiva): CartaoRetrospectiva[] {
  const cartoes: (CartaoRetrospectiva | null)[] = [
    r.passeios.quantidade > 0 ? { chave: 'passeios', valor: String(r.passeios.quantidade), rotulo: plural(r.passeios.quantidade, 'passeio com GPS', 'passeios com GPS') } : null,
    r.passeios.distanciaM >= 100 ? { chave: 'distancia', valor: `${formatarKmRetrospectiva(r.passeios.distanciaM)} km`, rotulo: 'caminhados juntos' } : null,
    r.passeios.duracaoMs >= 60000 ? { chave: 'tempo', valor: formatarTempoPasseio(r.passeios.duracaoMs), rotulo: 'de passeio' } : null,
    r.marcos > 0 ? { chave: 'marcos', valor: String(r.marcos), rotulo: plural(r.marcos, 'memória guardada', 'memórias guardadas') } : null,
    r.vacinas > 0 ? { chave: 'vacinas', valor: String(r.vacinas), rotulo: plural(r.vacinas, 'vacina aplicada', 'vacinas aplicadas') } : null,
    r.consultas > 0 ? { chave: 'consultas', valor: String(r.consultas), rotulo: plural(r.consultas, 'consulta no veterinário', 'consultas no veterinário') } : null,
    r.doses > 0 ? { chave: 'doses', valor: String(r.doses), rotulo: plural(r.doses, 'dose de remédio dada', 'doses de remédio dadas') } : null,
    r.peso
      ? { chave: 'peso', valor: `${kg(r.peso.inicio)} → ${kg(r.peso.fim)} kg`, rotulo: r.peso.delta === 0 ? 'peso estável ao longo do ano' : `${r.peso.delta > 0 ? '+' : '-'}${kg(Math.abs(r.peso.delta))} kg entre a primeira e a última pesagem` }
      : r.pesagens > 0 ? { chave: 'peso', valor: String(r.pesagens), rotulo: plural(r.pesagens, 'pesagem registrada', 'pesagens registradas') } : null,
    r.conquistas.length > 0 ? { chave: 'conquistas', valor: String(r.conquistas.length), rotulo: plural(r.conquistas.length, 'conquista', 'conquistas') } : null,
  ]
  return cartoes.filter((c): c is CartaoRetrospectiva => c !== null)
}

/**
 * Os destaques da imagem compartilhada (até `maximo`). Como no cartão do pet
 * (BUSINESS.md 5.35), a imagem não leva dado de saúde em detalhe: vacinas,
 * consultas, doses e pesagens entram somadas como "cuidados registrados", e o
 * peso nunca aparece.
 */
export function destaquesRetrospectiva(r: ResumoRetrospectiva, maximo = 4): CartaoRetrospectiva[] {
  const cuidados = r.vacinas + r.consultas + r.doses + r.pesagens
  const destaques: (CartaoRetrospectiva | null)[] = [
    r.passeios.quantidade > 0 ? { chave: 'passeios', valor: String(r.passeios.quantidade), rotulo: plural(r.passeios.quantidade, 'passeio', 'passeios') } : null,
    r.passeios.distanciaM >= 100 ? { chave: 'distancia', valor: `${formatarKmRetrospectiva(r.passeios.distanciaM)} km`, rotulo: 'caminhados' } : null,
    r.marcos > 0 ? { chave: 'marcos', valor: String(r.marcos), rotulo: plural(r.marcos, 'memória guardada', 'memórias guardadas') } : null,
    cuidados > 0 ? { chave: 'cuidados', valor: String(cuidados), rotulo: plural(cuidados, 'cuidado registrado', 'cuidados registrados') } : null,
    r.conquistas.length > 0 ? { chave: 'conquistas', valor: String(r.conquistas.length), rotulo: plural(r.conquistas.length, 'conquista', 'conquistas') } : null,
    r.passeios.duracaoMs >= 60000 ? { chave: 'tempo', valor: formatarTempoPasseio(r.passeios.duracaoMs), rotulo: 'de passeio' } : null,
  ]
  return destaques.filter((c): c is CartaoRetrospectiva => c !== null).slice(0, Math.max(0, maximo))
}

// ---------------------------------------------------------------------------
// Busca dos dados (servidor, sob as regras de acesso do tutor, e aparelho).
// ---------------------------------------------------------------------------

export type RetrospectivaCarregada = {
  resumo: ResumoRetrospectiva
  /** Links temporários (1 h) de até `FOTOS_RETROSPECTIVA` fotos de marcos do ano. */
  fotos: string[]
  /** O que não deu para ler; o resto do resumo continua valendo. */
  incompleto: ('passeios' | 'conquistas')[]
}

const PAGINA = 1000

function conferir<T>(resposta: { data: T[] | null; error: { message: string } | null }): T[] {
  if (resposta.error) throw new Error(resposta.error.message)
  return resposta.data ?? []
}

/** Doses confirmadas no ano, em páginas: um ano de remédio passa de mil linhas. */
async function dosesDoAno(petId: string, inicio: string, fim: string): Promise<{ confirmada_em: string | null }[]> {
  const remedios = conferir<{ id: string }>(await supabase.from('medications').select('id').eq('pet_id', petId))
  if (remedios.length === 0) return []
  const doses: { confirmada_em: string | null }[] = []
  for (let pagina = 0; ; pagina++) {
    const linhas = conferir<{ confirmada_em: string | null }>(
      await supabase
        .from('medication_doses')
        .select('confirmada_em')
        .in('medication_id', remedios.map((r) => r.id))
        .not('confirmada_em', 'is', null)
        .gte('confirmada_em', inicio)
        .lt('confirmada_em', fim)
        .order('confirmada_em', { ascending: true })
        .order('id', { ascending: true })
        .range(pagina * PAGINA, pagina * PAGINA + PAGINA - 1),
    )
    doses.push(...linhas)
    if (linhas.length < PAGINA) return doses
  }
}

/**
 * Busca as linhas do ano e devolve o resumo. Os passeios vêm do aparelho, a
 * mesma fonte do histórico e do selo de passeios: o ano inteiro conta, sem
 * depender do plano. Falha em passeios ou conquistas não derruba o resto.
 */
export async function carregarRetrospectiva(petId: string, tutorId: string | null, ano: number, agora: number = Date.now()): Promise<RetrospectivaCarregada> {
  const de = `${ano}-01-01`
  const ate = `${ano}-12-31`
  const incompleto: RetrospectivaCarregada['incompleto'] = []
  const [vacinas, pesos, consultas, marcos, doses, passeios, conquistas] = await Promise.all([
    supabase.from('vaccinations').select('aplicada_em').eq('pet_id', petId).gte('aplicada_em', de).lte('aplicada_em', ate).then((r) => conferir<{ aplicada_em: string }>(r)),
    supabase.from('weights').select('peso, medido_em').eq('pet_id', petId).gte('medido_em', de).lte('medido_em', ate).then((r) => conferir<{ peso: number | string; medido_em: string }>(r)),
    supabase.from('visits').select('realizada_em').eq('pet_id', petId).gte('realizada_em', de).lte('realizada_em', ate).then((r) => conferir<{ realizada_em: string }>(r)),
    supabase.from('marcos').select('id, data, foto_path').eq('pet_id', petId).gte('data', de).lte('data', ate).then((r) => conferir<{ id: string; data: string; foto_path: string | null }>(r)),
    dosesDoAno(petId, new Date(ano, 0, 1).toISOString(), new Date(ano + 1, 0, 1).toISOString()),
    tutorId
      ? repositorioPasseiosLocal(tutorId).carregar().catch(() => { incompleto.push('passeios'); return [] })
      : Promise.resolve([]),
    conferirConquistas(petId).then((estado) => [...estado.conquistas.entries()], () => { incompleto.push('conquistas'); return [] }),
  ])
  const resumo = resumirRetrospectiva({ vacinas, pesos, consultas, marcos, doses, passeios, conquistas }, ano, { petId, tutorId, agora })
  const caminhos = resumo.fotos.slice(0, FOTOS_RETROSPECTIVA)
  // Foto que não carrega não impede a retrospectiva.
  const links = await urlsFotos(caminhos).catch(() => ({}) as Record<string, string>)
  return { resumo, fotos: caminhos.flatMap((c) => (links[c] ? [links[c]] : [])), incompleto }
}
