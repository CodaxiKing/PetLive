/**
 * Diário de saúde: indicadores, opções e contas dos gráficos. Arquivo sem
 * dependências (nem Supabase nem React Native) para ser testado direto.
 * O diário guarda o que o tutor observou; nada aqui interpreta ou diagnostica.
 */

/** Cor do registro no gráfico: 'atencao' quer dizer fora do habitual, não doença. */
export type Tom = 'bom' | 'neutro' | 'atencao'

export type Opcao = {
  valor: string
  rotulo: string
  /** Altura da barra no gráfico, de 0 a 1. */
  nivel: number
  tom: Tom
}

export type ChaveOpcoes = 'humor' | 'apetite' | 'energia' | 'agua' | 'sono' | 'fezes' | 'urina' | 'mobilidade'
export type ChaveIndicador = ChaveOpcoes | 'coceira'

export type Indicador = {
  chave: ChaveOpcoes
  rotulo: string
  /** Pergunta curta mostrada no registro do dia. */
  pergunta: string
  opcoes: Opcao[]
}

export const INDICADORES: Indicador[] = [
  {
    chave: 'humor',
    rotulo: 'Humor',
    pergunta: 'Como está o humor?',
    opcoes: [
      { valor: 'feliz', rotulo: 'Feliz', nivel: 1, tom: 'bom' },
      { valor: 'normal', rotulo: 'Normal', nivel: 0.7, tom: 'neutro' },
      { valor: 'triste', rotulo: 'Triste', nivel: 0.35, tom: 'atencao' },
      { valor: 'irritado', rotulo: 'Irritado', nivel: 0.35, tom: 'atencao' },
    ],
  },
  {
    chave: 'apetite',
    rotulo: 'Apetite',
    pergunta: 'Comeu como de costume?',
    opcoes: [
      { valor: 'normal', rotulo: 'Normal', nivel: 0.7, tom: 'bom' },
      { valor: 'reduzido', rotulo: 'Reduzido', nivel: 0.4, tom: 'atencao' },
      { valor: 'aumentado', rotulo: 'Aumentado', nivel: 1, tom: 'atencao' },
      { valor: 'nao_comeu', rotulo: 'Não comeu', nivel: 0.12, tom: 'atencao' },
    ],
  },
  {
    chave: 'energia',
    rotulo: 'Energia',
    pergunta: 'E a disposição?',
    opcoes: [
      { valor: 'baixa', rotulo: 'Baixa', nivel: 0.35, tom: 'atencao' },
      { valor: 'normal', rotulo: 'Normal', nivel: 0.7, tom: 'bom' },
      { valor: 'alta', rotulo: 'Alta', nivel: 1, tom: 'bom' },
    ],
  },
  {
    chave: 'agua',
    rotulo: 'Água',
    pergunta: 'Bebeu água como de costume?',
    opcoes: [
      { valor: 'menos', rotulo: 'Menos', nivel: 0.35, tom: 'atencao' },
      { valor: 'normal', rotulo: 'Normal', nivel: 0.7, tom: 'bom' },
      { valor: 'mais', rotulo: 'Mais', nivel: 1, tom: 'atencao' },
    ],
  },
  {
    chave: 'sono',
    rotulo: 'Sono',
    pergunta: 'Como dormiu?',
    opcoes: [
      { valor: 'ruim', rotulo: 'Ruim', nivel: 0.35, tom: 'atencao' },
      { valor: 'normal', rotulo: 'Normal', nivel: 0.7, tom: 'neutro' },
      { valor: 'bom', rotulo: 'Bom', nivel: 1, tom: 'bom' },
    ],
  },
  {
    chave: 'fezes',
    rotulo: 'Fezes',
    pergunta: 'Como estavam as fezes?',
    opcoes: [
      { valor: 'normal', rotulo: 'Normal', nivel: 1, tom: 'bom' },
      { valor: 'mole', rotulo: 'Mole', nivel: 0.6, tom: 'atencao' },
      { valor: 'diarreia', rotulo: 'Diarreia', nivel: 0.3, tom: 'atencao' },
      { valor: 'ressecada', rotulo: 'Ressecada', nivel: 0.6, tom: 'atencao' },
      { valor: 'nao_fez', rotulo: 'Não fez', nivel: 0.12, tom: 'atencao' },
    ],
  },
  {
    chave: 'urina',
    rotulo: 'Urina',
    pergunta: 'E o xixi?',
    opcoes: [
      { valor: 'normal', rotulo: 'Normal', nivel: 0.7, tom: 'bom' },
      { valor: 'menos', rotulo: 'Menos', nivel: 0.35, tom: 'atencao' },
      { valor: 'mais', rotulo: 'Mais', nivel: 1, tom: 'atencao' },
      { valor: 'alterada', rotulo: 'Com alteração', nivel: 0.5, tom: 'atencao' },
    ],
  },
  {
    chave: 'mobilidade',
    rotulo: 'Mobilidade',
    pergunta: 'Andou e se levantou bem?',
    opcoes: [
      { valor: 'normal', rotulo: 'Normal', nivel: 1, tom: 'bom' },
      { valor: 'dificuldade', rotulo: 'Com dificuldade', nivel: 0.4, tom: 'atencao' },
    ],
  },
]

/** Ordem dos gráficos no histórico (a coceira é uma nota de 0 a 10). */
export const ORDEM_GRAFICOS: { chave: ChaveIndicador; rotulo: string }[] = [
  ...INDICADORES.slice(0, 7).map((i) => ({ chave: i.chave as ChaveIndicador, rotulo: i.rotulo })),
  { chave: 'coceira', rotulo: 'Coceira' },
  { chave: 'mobilidade', rotulo: 'Mobilidade' },
]

export const SINTOMAS_SUGERIDOS = [
  'Vômito',
  'Tosse',
  'Espirros',
  'Tremores',
  'Mancando',
  'Secreção nos olhos',
  'Secreção no nariz',
  'Ferida',
  'Queda de pelos',
  'Lambedura excessiva',
]

export const LIMITE_SINTOMAS = 12
export const LIMITE_SINTOMA = 40
export const LIMITE_OBSERVACAO = 500

/** Controle ambiental: o que pode ter desencadeado crises (alergia, respiração, comportamento). */
export const DESENCADEADORES = [
  { valor: 'calor', rotulo: 'Calor' },
  { valor: 'frio', rotulo: 'Frio' },
  { valor: 'tempo_seco', rotulo: 'Tempo seco' },
  { valor: 'chuva', rotulo: 'Chuva ou umidade' },
  { valor: 'poeira', rotulo: 'Poeira' },
  { valor: 'polen_grama', rotulo: 'Pólen ou grama' },
  { valor: 'produto_limpeza', rotulo: 'Produto de limpeza' },
  { valor: 'perfume_fumaca', rotulo: 'Perfume ou fumaça' },
  { valor: 'fogos_trovao', rotulo: 'Fogos ou trovão' },
  { valor: 'visitas', rotulo: 'Visitas ou festa' },
  { valor: 'mudanca_rotina', rotulo: 'Mudança na rotina' },
  { valor: 'viagem', rotulo: 'Viagem ou passeio longo' },
] as const
export const LIMITE_DESENCADEADORES = 12

/** O que o tutor preenche em um dia. Tudo opcional. */
export type DadosDiario = {
  humor: string | null
  apetite: string | null
  energia: string | null
  agua: string | null
  sono: string | null
  sono_horas: number | null
  fezes: string | null
  fezes_vezes: number | null
  urina: string | null
  coceira: number | null
  mobilidade: string | null
  sintomas: string[]
  observacao: string | null
  foto_path: string | null
  /** Ambiente do dia: temperatura (°C), umidade (%) e possíveis desencadeadores. */
  temperatura: number | null
  umidade: number | null
  desencadeadores: string[]
}

/** Linha da tabela public.diario_saude. */
export type RegistroDiario = DadosDiario & {
  id: string
  pet_id: string
  /** 'YYYY-MM-DD'. */
  data: string
  criado_por?: string | null
  atualizado_por?: string | null
  /** Registrado sem internet: ainda não chegou ao servidor. */
  pendente?: boolean
  /** Foto que só existe no aparelho, à espera de envio. */
  fotoPendente?: { uri: string; mimeType?: string } | null
}

export const DIARIO_VAZIO: DadosDiario = {
  humor: null,
  apetite: null,
  energia: null,
  agua: null,
  sono: null,
  sono_horas: null,
  fezes: null,
  fezes_vezes: null,
  urina: null,
  coceira: null,
  mobilidade: null,
  sintomas: [],
  observacao: null,
  foto_path: null,
  temperatura: null,
  umidade: null,
  desencadeadores: [],
}

/** Só os campos que o tutor preenche, sem as colunas de controle da linha. */
export function dadosDoRegistro(r: RegistroDiario): DadosDiario {
  return {
    humor: r.humor,
    apetite: r.apetite,
    energia: r.energia,
    agua: r.agua,
    sono: r.sono,
    sono_horas: r.sono_horas,
    fezes: r.fezes,
    fezes_vezes: r.fezes_vezes,
    urina: r.urina,
    coceira: r.coceira,
    mobilidade: r.mobilidade,
    sintomas: [...r.sintomas],
    observacao: r.observacao,
    foto_path: r.foto_path,
    temperatura: r.temperatura ?? null,
    umidade: r.umidade ?? null,
    desencadeadores: [...(r.desencadeadores ?? [])],
  }
}

/**
 * Leva para `atual` só o que mudou entre `base` e `novo`. Um dia editado sem
 * internet não apaga o que outra pessoa da guarda anotou nesse meio-tempo.
 */
export function aplicarMudancas(atual: DadosDiario, base: DadosDiario, novo: DadosDiario): DadosDiario {
  const pronto: Record<string, unknown> = { ...atual }
  for (const chave of Object.keys(DIARIO_VAZIO) as (keyof DadosDiario)[]) {
    const antes = base[chave]
    const depois = novo[chave]
    if (Array.isArray(antes) && Array.isArray(depois)) {
      const mantidos = (atual[chave] as string[]).filter((v) => !antes.includes(v) || depois.includes(v))
      pronto[chave] = [...mantidos, ...depois.filter((v) => !antes.includes(v) && !mantidos.includes(v))]
    } else if (antes !== depois) {
      pronto[chave] = depois
    }
  }
  return pronto as DadosDiario
}

export const AVISO_DIARIO =
  'O diário organiza o que você observa e não substitui a avaliação do veterinário. Se algo preocupar, procure atendimento.'

const p2 = (n: number) => String(n).padStart(2, '0')

/** Data local do aparelho em 'YYYY-MM-DD' (o toISOString usaria o UTC). */
export function isoLocal(data: Date): string {
  return `${data.getFullYear()}-${p2(data.getMonth() + 1)}-${p2(data.getDate())}`
}

/** Soma dias a 'YYYY-MM-DD' sem passar por fuso. */
export function somarDiasIso(iso: string, dias: number): string {
  const [a, m, d] = iso.split('-').map(Number)
  const data = new Date(Date.UTC(a, m - 1, d + dias))
  return `${data.getUTCFullYear()}-${p2(data.getUTCMonth() + 1)}-${p2(data.getUTCDate())}`
}

/** Os últimos `dias` dias terminando em `hoje`, do mais antigo para o mais novo. */
export function diasDoPeriodo(hoje: string, dias: number): string[] {
  return Array.from({ length: dias }, (_, i) => somarDiasIso(hoje, i - (dias - 1)))
}

/** 'YYYY-MM-DD' -> 'DD/MM'. */
export function diaMes(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

/** Tira espaços, repetidos (sem diferenciar maiúsculas) e o que passa dos limites. */
export function limparSintomas(lista: string[]): string[] {
  const vistos = new Set<string>()
  const saida: string[] = []
  for (const bruto of lista) {
    const texto = bruto.trim().replace(/\s+/g, ' ').slice(0, LIMITE_SINTOMA).trim()
    const chave = texto.toLocaleLowerCase('pt-BR')
    if (!texto || vistos.has(chave)) continue
    vistos.add(chave)
    saida.push(texto)
    if (saida.length === LIMITE_SINTOMAS) break
  }
  return saida
}

/** '7,5' -> 7.5 horas de sono. Vazio = null; inválido = undefined. */
export function horasParaNumero(bruto: string): number | null | undefined {
  const texto = bruto.trim().replace(',', '.')
  if (!texto) return null
  if (!/^\d{1,2}(\.\d)?$/.test(texto)) return undefined
  const valor = Number(texto)
  return valor <= 24 ? valor : undefined
}

/** '3' -> 3 vezes. Vazio = null; inválido = undefined. */
export function vezesParaNumero(bruto: string): number | null | undefined {
  const texto = bruto.trim()
  if (!texto) return null
  if (!/^\d{1,2}$/.test(texto)) return undefined
  const valor = Number(texto)
  return valor <= 20 ? valor : undefined
}

/** Nada marcado, nenhum sintoma, nenhuma anotação e nenhuma foto. */
export function diarioVazio(d: DadosDiario): boolean {
  return (
    INDICADORES.every((i) => d[i.chave] == null) &&
    d.coceira == null &&
    d.sono_horas == null &&
    d.fezes_vezes == null &&
    d.sintomas.length === 0 &&
    !d.observacao?.trim() &&
    !d.foto_path &&
    d.temperatura == null &&
    d.umidade == null &&
    d.desencadeadores.length === 0
  )
}

/** Mensagem do primeiro problema, ou null quando dá para salvar. */
export function validarDiario(d: DadosDiario): string | null {
  if (diarioVazio(d)) return 'Marque pelo menos um item para salvar o dia.'
  for (const i of INDICADORES) {
    const valor = d[i.chave]
    if (valor != null && !i.opcoes.some((o) => o.valor === valor)) return `Escolha uma opção válida em ${i.rotulo}.`
  }
  if (d.coceira != null && (!Number.isInteger(d.coceira) || d.coceira < 0 || d.coceira > 10)) return 'A coceira vai de 0 a 10.'
  if (d.sono_horas != null && !(d.sono_horas >= 0 && d.sono_horas <= 24)) return 'As horas de sono vão de 0 a 24.'
  if (d.fezes_vezes != null && (!Number.isInteger(d.fezes_vezes) || d.fezes_vezes < 0 || d.fezes_vezes > 20)) return 'Informe quantas vezes, de 0 a 20.'
  if (d.sintomas.length > LIMITE_SINTOMAS) return `Registre até ${LIMITE_SINTOMAS} sintomas por dia.`
  if (d.sintomas.some((s) => !s.trim() || s.length > LIMITE_SINTOMA)) return `Cada sintoma pode ter até ${LIMITE_SINTOMA} caracteres.`
  if ((d.observacao?.length ?? 0) > LIMITE_OBSERVACAO) return `A anotação pode ter até ${LIMITE_OBSERVACAO} caracteres.`
  if (d.temperatura != null && !(d.temperatura >= -20 && d.temperatura <= 55)) return 'A temperatura vai de -20 a 55 °C.'
  if (d.umidade != null && (!Number.isInteger(d.umidade) || d.umidade < 0 || d.umidade > 100)) return 'A umidade vai de 0 a 100%.'
  if (d.desencadeadores.length > LIMITE_DESENCADEADORES) return `Marque até ${LIMITE_DESENCADEADORES} desencadeadores.`
  return null
}

/** Deixa o registro pronto para gravar: textos aparados e vazios como null. */
export function normalizarDiario(d: DadosDiario): DadosDiario {
  return {
    ...d,
    sintomas: limparSintomas(d.sintomas),
    observacao: d.observacao?.trim() || null,
    desencadeadores: [...new Set(d.desencadeadores.map((x) => x.trim()).filter((x) => x && x.length <= 40))].slice(0, LIMITE_DESENCADEADORES),
  }
}

/** Tom da nota de coceira: até 3 leve, de 4 a 6 moderada, 7 ou mais forte. */
export function tomCoceira(nota: number): Tom {
  return nota <= 3 ? 'bom' : nota <= 6 ? 'neutro' : 'atencao'
}

export type PontoSerie = {
  data: string
  /** Altura da barra de 0 a 1; null quando não houve registro do indicador no dia. */
  nivel: number | null
  tom: Tom | null
  rotulo: string | null
}

function pontoDo(registro: RegistroDiario | undefined, chave: ChaveIndicador, data: string): PontoSerie {
  const vazio: PontoSerie = { data, nivel: null, tom: null, rotulo: null }
  if (!registro) return vazio
  if (chave === 'coceira') {
    const nota = registro.coceira
    if (nota == null) return vazio
    // A nota 0 ainda aparece como uma barra baixa, para diferenciar de "sem registro".
    return { data, nivel: Math.max(nota / 10, 0.08), tom: tomCoceira(nota), rotulo: `${nota}/10` }
  }
  const opcao = INDICADORES.find((i) => i.chave === chave)?.opcoes.find((o) => o.valor === registro[chave])
  return opcao ? { data, nivel: opcao.nivel, tom: opcao.tom, rotulo: opcao.rotulo } : vazio
}

/** Um ponto por dia do período (com os dias sem registro), para o gráfico. */
export function serieIndicador(registros: RegistroDiario[], chave: ChaveIndicador, hoje: string, dias: number): PontoSerie[] {
  const porDia = new Map(registros.map((r) => [r.data, r]))
  return diasDoPeriodo(hoje, dias).map((data) => pontoDo(porDia.get(data), chave, data))
}

export type ResumoSerie = { registrados: number; foraDoHabitual: number; texto: string }

/** "5 de 7 dias · 2 fora do habitual": a legenda de cada gráfico. */
export function resumoSerie(serie: PontoSerie[]): ResumoSerie {
  const registrados = serie.filter((p) => p.nivel != null).length
  const foraDoHabitual = serie.filter((p) => p.tom === 'atencao').length
  const base = registrados === 0 ? 'Sem registros' : `${registrados} de ${serie.length} dias`
  const texto = foraDoHabitual > 0 ? `${base} · ${foraDoHabitual} fora do habitual` : base
  return { registrados, foraDoHabitual, texto }
}

/** Linha curta do dia na lista: "Feliz · Apetite reduzido · Coceira 6/10 · Tosse". */
export function resumoDoDia(r: DadosDiario): string {
  const partes: string[] = []
  for (const i of INDICADORES) {
    const opcao = i.opcoes.find((o) => o.valor === r[i.chave])
    if (!opcao) continue
    // O humor fala por si; nos outros o rótulo sozinho ("Normal") não diz de quê.
    partes.push(i.chave === 'humor' ? opcao.rotulo : `${i.rotulo} ${opcao.rotulo.toLocaleLowerCase('pt-BR')}`)
  }
  if (r.coceira != null) partes.push(`Coceira ${r.coceira}/10`)
  partes.push(...r.sintomas)
  if (r.sono == null && r.sono_horas != null) partes.push(`Sono de ${String(r.sono_horas).replace('.', ',')} h`)
  if (r.fezes == null && r.fezes_vezes != null) partes.push(`Fezes ${r.fezes_vezes}x`)
  if (partes.length === 0 && r.observacao?.trim()) partes.push('Anotação')
  if (partes.length === 0 && r.foto_path) partes.push('Foto')
  return partes.join(' · ')
}

/** Quantos dias seguidos com registro, contando de hoje (ou de ontem, se hoje ainda não tem). */
export function diasSeguidos(registros: RegistroDiario[], hoje: string): number {
  const dias = new Set(registros.map((r) => r.data))
  let cursor = dias.has(hoje) ? hoje : somarDiasIso(hoje, -1)
  let total = 0
  while (dias.has(cursor)) {
    total++
    cursor = somarDiasIso(cursor, -1)
  }
  return total
}
