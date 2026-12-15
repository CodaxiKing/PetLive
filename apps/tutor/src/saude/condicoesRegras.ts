/**
 * Minha Saúde: regras dos registros por condição. Confere o que foi
 * digitado contra o catálogo, resume um registro em uma linha e monta as
 * séries dos gráficos. Arquivo sem Supabase nem React Native.
 */
import type { CampoCondicao, Condicao, OpcaoCampo } from './condicoesCatalogo'
import { diasDoPeriodo, isoLocal, type PontoSerie, type Tom } from './diarioRegras'

export type ValorCampo = number | string | string[] | boolean
export type DadosRegistro = Record<string, ValorCampo>

/** Linha de public.condicoes_saude. */
export type CondicaoPet = {
  id: string
  pet_id: string
  tipo: string
  /** 'YYYY-MM-DD' ou null quando o tutor não lembra. */
  diagnosticada_em: string | null
  veterinario: string | null
  observacao: string | null
  ativa: boolean
  encerrada_em: string | null
  criado_em: string
}

/** Linha de public.condicao_registros. */
export type RegistroCondicao = {
  id: string
  condicao_id: string
  pet_id: string
  /** Instante do registro (ISO). */
  registrado_em: string
  dados: DadosRegistro
  observacao: string | null
  foto_path: string | null
  criado_por?: string | null
}

export const LIMITE_OBSERVACAO_CONDICAO = 500

const ehTexto = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max
const CHAVE = /^[a-z][a-z0-9_]{0,39}$/

function conferirOpcoes(v: unknown): OpcaoCampo[] | null {
  if (!Array.isArray(v) || v.length < 2 || v.length > 20) return null
  const saida: OpcaoCampo[] = []
  for (const item of v) {
    if (!item || typeof item !== 'object') return null
    const { valor, rotulo, atencao } = item as Record<string, unknown>
    if (typeof valor !== 'string' || !CHAVE.test(valor) || !ehTexto(rotulo, 40)) return null
    if (atencao !== undefined && typeof atencao !== 'boolean') return null
    if (saida.some((s) => s.valor === valor)) return null
    saida.push(atencao ? { valor, rotulo, atencao } : { valor, rotulo })
  }
  return saida
}

function conferirCampo(v: unknown): CampoCondicao | null {
  if (!v || typeof v !== 'object') return null
  const c = v as Record<string, unknown>
  if (typeof c.chave !== 'string' || !CHAVE.test(c.chave) || !ehTexto(c.rotulo, 60)) return null
  if (c.ajuda !== undefined && !ehTexto(c.ajuda, 160)) return null
  const base = { chave: c.chave, rotulo: c.rotulo, ...(c.ajuda ? { ajuda: c.ajuda as string } : {}) }
  const grafico = c.grafico === true ? { grafico: true as const } : {}
  switch (c.tipo) {
    case 'escala':
      return typeof c.maiorPior === 'boolean' ? { ...base, tipo: 'escala', maiorPior: c.maiorPior, ...grafico } : null
    case 'numero': {
      const { min, max, decimais, unidade } = c
      if (typeof min !== 'number' || typeof max !== 'number' || !(min < max) || (decimais !== 0 && decimais !== 1) || !ehTexto(unidade, 12)) return null
      return { ...base, tipo: 'numero', unidade, min, max, decimais, ...grafico }
    }
    case 'opcao':
    case 'multi': {
      const opcoes = conferirOpcoes(c.opcoes)
      return opcoes ? { ...base, tipo: c.tipo, opcoes } : null
    }
    case 'sim_nao':
      return { ...base, tipo: 'sim_nao', ...(c.simAtencao === true ? { simAtencao: true } : {}) }
    case 'texto':
      return typeof c.limite === 'number' && Number.isInteger(c.limite) && c.limite >= 1 && c.limite <= 300 ? { ...base, tipo: 'texto', limite: c.limite } : null
    default:
      return null
  }
}

/** Confere uma linha do catálogo vinda do servidor. Qualquer dúvida devolve null (fica a cópia embutida). */
export function conferirCondicao(v: unknown): Condicao | null {
  if (!v || typeof v !== 'object') return null
  const c = v as Record<string, unknown>
  if (typeof c.tipo !== 'string' || !CHAVE.test(c.tipo) || !ehTexto(c.nome, 60) || !ehTexto(c.descricao, 160) || typeof c.episodio !== 'boolean') return null
  const r = c.registro as Record<string, unknown> | null
  if (!r || typeof r !== 'object' || !ehTexto(r.singular, 20) || !ehTexto(r.plural, 20)) return null
  if (!Array.isArray(c.campos) || c.campos.length < 1 || c.campos.length > 12) return null
  const campos: CampoCondicao[] = []
  for (const bruto of c.campos) {
    const campo = conferirCampo(bruto)
    if (!campo || campos.some((x) => x.chave === campo.chave)) return null
    campos.push(campo)
  }
  return { tipo: c.tipo, nome: c.nome, descricao: c.descricao, episodio: c.episodio, registro: { singular: r.singular, plural: r.plural }, campos }
}

/**
 * Catálogo em uso: as condições embutidas, na ordem delas, com a versão do
 * servidor quando ela é válida. Tipos que o app não conhece ficam de fora
 * (o banco só aceita os tipos conhecidos).
 */
export function juntarCatalogo(embutido: Condicao[], remoto: unknown[]): Condicao[] {
  const validas = new Map<string, Condicao>()
  for (const linha of remoto) {
    const c = conferirCondicao(linha)
    if (c) validas.set(c.tipo, c)
  }
  return embutido.map((c) => validas.get(c.tipo) ?? c)
}

/** "7,5" -> 7.5 dentro dos limites do campo. Vazio = null; inválido = undefined. */
export function lerNumeroCampo(campo: Extract<CampoCondicao, { tipo: 'numero' }>, bruto: string): number | null | undefined {
  const texto = bruto.trim().replace(',', '.')
  if (!texto) return null
  const formato = campo.decimais === 0 ? /^\d{1,6}$/ : /^\d{1,6}(\.\d)?$/
  if (!formato.test(texto)) return undefined
  const valor = Number(texto)
  return valor >= campo.min && valor <= campo.max ? valor : undefined
}

export function formatarNumero(valor: number): string {
  return String(Math.round(valor * 10) / 10).replace('.', ',')
}

function valorValido(campo: CampoCondicao, v: unknown): ValorCampo | undefined {
  switch (campo.tipo) {
    case 'escala':
      return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 10 ? v : undefined
    case 'numero':
      return typeof v === 'number' && Number.isFinite(v) && v >= campo.min && v <= campo.max ? Math.round(v * 10 ** campo.decimais) / 10 ** campo.decimais : undefined
    case 'opcao':
      return typeof v === 'string' && campo.opcoes.some((o) => o.valor === v) ? v : undefined
    case 'multi': {
      if (!Array.isArray(v)) return undefined
      const marcadas = campo.opcoes.map((o) => o.valor).filter((valor) => v.includes(valor))
      return marcadas.length > 0 ? marcadas : undefined
    }
    case 'sim_nao':
      return typeof v === 'boolean' ? v : undefined
    case 'texto': {
      const texto = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, campo.limite) : ''
      return texto || undefined
    }
  }
}

/** Só os campos do catálogo com valor válido; o resto (vazio, desconhecido, fora da faixa) sai. */
export function limparDados(condicao: Condicao, dados: Record<string, unknown>): DadosRegistro {
  const saida: DadosRegistro = {}
  for (const campo of condicao.campos) {
    const valor = valorValido(campo, dados[campo.chave])
    if (valor !== undefined) saida[campo.chave] = valor
  }
  return saida
}

/** Mensagem do problema, ou null quando dá para salvar. Os dados já devem estar limpos. */
export function validarRegistro(dados: DadosRegistro, observacao: string | null, temFoto: boolean): string | null {
  if ((observacao?.length ?? 0) > LIMITE_OBSERVACAO_CONDICAO) return `A anotação pode ter até ${LIMITE_OBSERVACAO_CONDICAO} caracteres.`
  if (Object.keys(dados).length === 0 && !observacao?.trim() && !temFoto) return 'Preencha pelo menos um item para salvar.'
  return null
}

function textoDoCampo(campo: CampoCondicao, valor: ValorCampo): string | null {
  switch (campo.tipo) {
    case 'escala':
      return typeof valor === 'number' ? `${campo.rotulo} ${valor}/10` : null
    case 'numero':
      return typeof valor === 'number' ? `${campo.rotulo} ${formatarNumero(valor)} ${campo.unidade}` : null
    case 'opcao': {
      const opcao = campo.opcoes.find((o) => o.valor === valor)
      return opcao ? `${campo.rotulo}: ${opcao.rotulo.toLocaleLowerCase('pt-BR')}` : null
    }
    case 'multi': {
      if (!Array.isArray(valor)) return null
      const rotulos = campo.opcoes.filter((o) => valor.includes(o.valor)).map((o) => o.rotulo)
      return rotulos.length ? `${campo.rotulo}: ${rotulos.join(', ').toLocaleLowerCase('pt-BR')}` : null
    }
    case 'sim_nao':
      return typeof valor === 'boolean' ? `${campo.rotulo}: ${valor ? 'sim' : 'não'}` : null
    case 'texto':
      return typeof valor === 'string' ? `${campo.rotulo}: ${valor}` : null
  }
}

/** Cada campo preenchido como uma linha ("Coceira 7/10"), na ordem do catálogo. */
export function linhasDoRegistro(condicao: Condicao, dados: DadosRegistro): string[] {
  return condicao.campos.flatMap((campo) => {
    const valor = dados[campo.chave]
    const texto = valor === undefined ? null : textoDoCampo(campo, valor)
    return texto ? [texto] : []
  })
}

/** O registro tem algo marcado como fora do habitual (opção, sim/não ou nota na faixa alta). */
export function registroPedeAtencao(condicao: Condicao, dados: DadosRegistro): boolean {
  return condicao.campos.some((campo) => {
    const valor = dados[campo.chave]
    if (valor === undefined) return false
    if (campo.tipo === 'escala') return typeof valor === 'number' && tomEscala(valor, campo.maiorPior) === 'atencao'
    if (campo.tipo === 'opcao') return campo.opcoes.some((o) => o.valor === valor && o.atencao)
    if (campo.tipo === 'sim_nao') return campo.simAtencao === true && valor === true
    return false
  })
}

/** Tom da nota conforme o sentido da escala. */
export function tomEscala(nota: number, maiorPior: boolean): Tom {
  const pior = maiorPior ? nota : 10 - nota
  return pior <= 3 ? 'bom' : pior <= 6 ? 'neutro' : 'atencao'
}

/** Dia local ('YYYY-MM-DD') de um instante ISO. */
export function diaDoInstante(iso: string): string {
  return isoLocal(new Date(iso))
}

/** Campos que viram gráfico no painel. */
export function camposDeGrafico(condicao: Condicao): Extract<CampoCondicao, { tipo: 'escala' | 'numero' }>[] {
  return condicao.campos.filter((c): c is Extract<CampoCondicao, { tipo: 'escala' | 'numero' }> => (c.tipo === 'escala' || c.tipo === 'numero') && c.grafico === true)
}

/**
 * Série diária de um campo numérico: a média do dia quando há mais de um
 * registro. Notas usam a escala fixa de 0 a 10; medidas (glicemia, peso)
 * usam a faixa do próprio período, para a variação aparecer.
 */
export function serieCampo(registros: RegistroCondicao[], campo: Extract<CampoCondicao, { tipo: 'escala' | 'numero' }>, hoje: string, dias: number): PontoSerie[] {
  const porDia = new Map<string, number[]>()
  for (const r of registros) {
    const valor = r.dados[campo.chave]
    if (typeof valor !== 'number') continue
    const dia = diaDoInstante(r.registrado_em)
    porDia.set(dia, [...(porDia.get(dia) ?? []), valor])
  }
  const periodo = diasDoPeriodo(hoje, dias)
  const medias = periodo.map((dia) => {
    const valores = porDia.get(dia)
    return valores ? valores.reduce((s, v) => s + v, 0) / valores.length : null
  })
  const presentes = medias.filter((m): m is number => m != null)
  const menor = Math.min(...presentes)
  const maior = Math.max(...presentes)
  return periodo.map((data, i) => {
    const media = medias[i]
    if (media == null) return { data, nivel: null, tom: null, rotulo: null }
    if (campo.tipo === 'escala') {
      const nota = Math.round(media * 10) / 10
      return { data, nivel: Math.max(nota / 10, 0.08), tom: tomEscala(nota, campo.maiorPior), rotulo: `${formatarNumero(nota)}/10` }
    }
    const nivel = maior === menor ? 0.6 : 0.2 + ((media - menor) / (maior - menor)) * 0.8
    return { data, nivel, tom: 'neutro', rotulo: `${formatarNumero(media)} ${campo.unidade}` }
  })
}

/** Série diária de episódios (crises): quantos por dia. */
export function serieEpisodios(registros: RegistroCondicao[], condicao: Condicao, hoje: string, dias: number): PontoSerie[] {
  const porDia = new Map<string, number>()
  for (const r of registros) {
    const dia = diaDoInstante(r.registrado_em)
    porDia.set(dia, (porDia.get(dia) ?? 0) + 1)
  }
  const periodo = diasDoPeriodo(hoje, dias)
  const maior = Math.max(1, ...periodo.map((d) => porDia.get(d) ?? 0))
  return periodo.map((data) => {
    const total = porDia.get(data) ?? 0
    if (total === 0) return { data, nivel: null, tom: null, rotulo: null }
    return { data, nivel: Math.max(total / maior, 0.2), tom: 'atencao', rotulo: `${total} ${total === 1 ? condicao.registro.singular : condicao.registro.plural}` }
  })
}

export type ResumoCondicao = {
  /** Registros dentro do período. */
  noPeriodo: number
  /** Dias desde o último registro; null sem registros. */
  diasDesdeUltimo: number | null
  texto: string
}

/** "3 crises em 30 dias · última há 5 dias". */
export function resumoCondicao(registros: RegistroCondicao[], condicao: Condicao, hoje: string, dias: number): ResumoCondicao {
  const periodo = new Set(diasDoPeriodo(hoje, dias))
  const diasRegistrados = registros.map((r) => diaDoInstante(r.registrado_em))
  const noPeriodo = diasRegistrados.filter((d) => periodo.has(d)).length
  const ultimo = diasRegistrados.sort().at(-1) ?? null
  const diasDesdeUltimo = ultimo == null ? null : Math.max(0, Math.round((Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${ultimo}T00:00:00Z`)) / 86_400_000))
  const nome = noPeriodo === 1 ? condicao.registro.singular : condicao.registro.plural
  const contagem = noPeriodo === 0 ? `Sem ${condicao.registro.plural} em ${dias} dias` : `${noPeriodo} ${nome} em ${dias} dias`
  const feminino = condicao.registro.singular.endsWith('e') || condicao.registro.singular.endsWith('a')
  const quando =
    diasDesdeUltimo == null ? null : `${feminino ? 'última' : 'último'} ${diasDesdeUltimo === 0 ? 'hoje' : diasDesdeUltimo === 1 ? 'ontem' : `há ${diasDesdeUltimo} dias`}`
  return { noPeriodo, diasDesdeUltimo, texto: quando ? `${contagem} · ${quando}` : contagem }
}

/** "Há 2 anos", "Há 3 meses", "Há 12 dias": tempo desde o diagnóstico. Null sem data. */
export function tempoDesde(dataIso: string | null, hoje: string): string | null {
  if (!dataIso) return null
  const dias = Math.round((Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${dataIso}T00:00:00Z`)) / 86_400_000)
  if (!(dias >= 0)) return null
  if (dias === 0) return 'Hoje'
  if (dias < 60) return `Há ${dias} ${dias === 1 ? 'dia' : 'dias'}`
  const meses = Math.floor(dias / 30.44)
  if (meses < 24) return `Há ${meses} meses`
  return `Há ${Math.floor(dias / 365.25)} anos`
}
