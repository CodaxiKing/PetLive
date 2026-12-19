/**
 * Relatório pré-consulta: o que mudou nos registros desde a última consulta,
 * comparado com o mesmo número de dias antes dela. Só conta e compara; não
 * diz se a mudança é boa, ruim ou o que a causou. Arquivo sem rede.
 */
import { camposDeGrafico, diaDoInstante, formatarNumero, type RegistroCondicao } from './condicoesRegras'
import { diasDoPeriodo, ORDEM_GRAFICOS, resumoSerie, serieIndicador, somarDiasIso } from './diarioRegras'
import { estatisticas, frequenciaSintomas, inicioDoPeriodo, type ConsultaAnterior, type DadosRelatorio, type GrupoMudanca } from './relatorioVet'

/** Consulta mais antiga que isto: o relatório cobre só os últimos dias. */
export const MAXIMO_DIAS_PRE_CONSULTA = 365

const DIA_MS = 86_400_000
const data = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`

/**
 * A última consulta antes de hoje e quantos dias o relatório cobre, contando
 * o dia dela. A de hoje não conta: o relatório é para levar a ela.
 */
export function ultimaConsulta(consultas: { motivo: string; realizada_em: string }[], hoje: string): { consulta: ConsultaAnterior; dias: number } | null {
  const ultima = consultas.filter((c) => c.realizada_em.slice(0, 10) < hoje).sort((a, b) => b.realizada_em.localeCompare(a.realizada_em))[0]
  if (!ultima) return null
  const dia = ultima.realizada_em.slice(0, 10)
  const total = Math.round((Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${dia}T00:00:00Z`)) / DIA_MS) + 1
  return { consulta: { motivo: ultima.motivo, realizada_em: dia, limitada: total > MAXIMO_DIAS_PRE_CONSULTA }, dias: Math.min(total, MAXIMO_DIAS_PRE_CONSULTA) }
}

function mudancasPeso(d: DadosRelatorio, desde: string): string[] {
  const pesos = d.pesos.filter((p) => p.medido_em <= d.hoje).sort((a, b) => a.medido_em.localeCompare(b.medido_em))
  const ultimo = pesos.at(-1)
  if (!ultimo || ultimo.medido_em < desde) return []
  // A pesagem do próprio dia da consulta serve de ponto de partida.
  const base = pesos.filter((p) => p.medido_em <= desde).at(-1)
  if (!base) return [`${formatarNumero(ultimo.peso)} kg em ${data(ultimo.medido_em)}, sem pesagem anterior para comparar`]
  if (base.medido_em === ultimo.medido_em) return []
  const diferenca = Math.round((ultimo.peso - base.peso) * 10) / 10
  const texto = diferenca === 0 ? 'sem mudança' : `${diferenca > 0 ? '+' : ''}${formatarNumero(diferenca)} kg`
  return [`De ${formatarNumero(base.peso)} kg (${data(base.medido_em)}) para ${formatarNumero(ultimo.peso)} kg (${data(ultimo.medido_em)}): ${texto}`]
}

function mudancasCondicoes(d: DadosRelatorio, desde: string, antesDe: string): string[] {
  return d.condicoes.flatMap(({ condicao, definicao, registros }) => {
    const itens: string[] = []
    const inicio = diaDoInstante(condicao.criado_em)
    if (condicao.diagnosticada_em && condicao.diagnosticada_em >= desde) itens.push(`diagnóstico informado em ${data(condicao.diagnosticada_em)}`)
    else if (inicio >= desde) itens.push(`acompanhamento no app desde ${data(inicio)}`)
    if (condicao.encerrada_em && condicao.encerrada_em >= desde) itens.push(`acompanhamento encerrado em ${data(condicao.encerrada_em)}`)

    const entre = (de: string, ate: string): RegistroCondicao[] => registros.filter((r) => diaDoInstante(r.registrado_em) >= de && diaDoInstante(r.registrado_em) <= ate)
    const agora = entre(desde, d.hoje)
    const antes = entre(antesDe, somarDiasIso(desde, -1))
    if (definicao.episodio && (agora.length > 0 || antes.length > 0)) {
      const total = (n: number) => (n === 0 ? `sem ${definicao.registro.plural}` : `${n} ${n === 1 ? definicao.registro.singular : definicao.registro.plural}`)
      // "Sem crises antes" só vale quando a condição já era acompanhada antes.
      const comparar = antes.length > 0 || inicio <= antesDe
      itens.push(comparar ? `${total(agora.length)}; antes, ${total(antes.length)}` : total(agora.length))
    }
    for (const campo of camposDeGrafico(definicao)) {
      const a = estatisticas(agora, campo.chave)
      const b = estatisticas(antes, campo.chave)
      if (!a || !b) continue
      const media = (e: { media: number; total: number }) => `${formatarNumero(e.media)}${campo.tipo === 'numero' ? ` ${campo.unidade}` : '/10'} (${e.total} ${e.total === 1 ? 'registro' : 'registros'})`
      itens.push(`${campo.rotulo.toLocaleLowerCase('pt-BR')}, média ${media(a)}; antes, ${media(b)}`)
    }
    return itens.map((i) => `${definicao.nome}: ${i}`)
  })
}

function mudancasDiario(d: DadosRelatorio, desde: string, antesDe: string): string[] {
  const vespera = somarDiasIso(desde, -1)
  const agora = d.diario.filter((r) => r.data >= desde && r.data <= d.hoje)
  const antes = d.diario.filter((r) => r.data >= antesDe && r.data <= vespera)
  if (agora.length === 0) return []
  const itens: string[] = []

  const sintomas = frequenciaSintomas(agora)
  const anteriores = new Map(frequenciaSintomas(antes).map((s) => [s.sintoma.toLocaleLowerCase('pt-BR'), s] as const))
  for (const s of sintomas) {
    const antigo = anteriores.get(s.sintoma.toLocaleLowerCase('pt-BR'))
    const comparacao = antes.length === 0 ? '' : antigo ? `; antes, ${dias(antigo.dias)}` : '; não aparecia antes'
    itens.push(`${s.sintoma}: ${dias(s.dias)}${comparacao}`)
  }
  const atuais = new Set(sintomas.map((s) => s.sintoma.toLocaleLowerCase('pt-BR')))
  for (const [chave, s] of anteriores) if (!atuais.has(chave)) itens.push(`${s.sintoma}: não anotado desde a consulta; antes, ${dias(s.dias)}`)

  for (const { chave, rotulo } of ORDEM_GRAFICOS) {
    const a = resumoSerie(serieIndicador(agora, chave, d.hoje, d.dias))
    const b = resumoSerie(serieIndicador(antes, chave, vespera, d.dias))
    if (a.registrados === 0 || (a.foraDoHabitual === 0 && b.foraDoHabitual === 0)) continue
    itens.push(`${rotulo}: fora do habitual em ${a.foraDoHabitual} de ${dias(a.registrados)}${b.registrados > 0 ? `; antes, ${b.foraDoHabitual} de ${b.registrados}` : ''}`)
  }
  if (itens.length > 0 && antes.length === 0) itens.push('Sem diário antes da consulta para comparar')
  return itens
}

function mudancasTratamentos(d: DadosRelatorio, desde: string): string[] {
  return d.tratamentos.flatMap((t) => {
    const nome = [t.nome, t.dose].filter(Boolean).join(' ')
    const itens: string[] = []
    if (t.inicio >= desde && t.inicio <= d.hoje) itens.push(`Começou ${nome} em ${data(t.inicio)}`)
    if (t.fim && t.fim >= desde && t.fim < d.hoje) itens.push(`Terminou ${nome} em ${data(t.fim)}`)
    // Encerrado à mão não guarda a data; só entra se houve dose desde a consulta.
    else if (!t.ativo && t.dosesDadas > 0 && !(t.fim && t.fim < desde)) itens.push(`Encerrou ${nome}, sem data anotada`)
    return itens
  })
}

/** Os grupos com alguma mudança; lista vazia quando nada mudou nos registros. */
export function mudancasDesdeConsulta(d: DadosRelatorio): GrupoMudanca[] {
  const desde = inicioDoPeriodo(d.hoje, d.dias)
  const antesDe = diasDoPeriodo(somarDiasIso(desde, -1), d.dias)[0] ?? desde
  const grupos: GrupoMudanca[] = [
    { secao: 'condicoes', titulo: 'Condições', itens: mudancasCondicoes(d, desde, antesDe) },
    { secao: 'diario', titulo: 'Diário de saúde', itens: mudancasDiario(d, desde, antesDe) },
    { secao: 'tratamentos', titulo: 'Remédios e suplementos', itens: mudancasTratamentos(d, desde) },
    { secao: 'peso', titulo: 'Peso', itens: mudancasPeso(d, desde) },
    { secao: 'vacinas', titulo: 'Vacinas', itens: d.vacinas.flatMap((v) => (v.aplicada_em && v.aplicada_em >= desde && v.aplicada_em <= d.hoje ? [`${v.nome}, aplicada em ${data(v.aplicada_em)}`] : [])) },
  ]
  return grupos.filter((g) => g.itens.length > 0)
}
