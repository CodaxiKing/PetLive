/**
 * Mapa corporal: silhuetas de cão e de gato, regiões do corpo, marcações
 * (feridas, coceiras, nódulos, lesões) e a evolução de cada uma. O app só
 * guarda o que o tutor marcou e mediu; não avalia a lesão.
 * Arquivo sem Supabase nem React Native.
 */

/** Tela de desenho da silhueta: o pet de lado, olhando para a esquerda. */
export const MAPA = { largura: 300, altura: 200 } as const

export type Forma =
  | { t: 'elipse'; cx: number; cy: number; rx: number; ry: number }
  | { t: 'ret'; x: number; y: number; w: number; h: number; r: number }
  /** Polígono fechado ('d' de path). `escuro` desenha em tom mais forte (orelha). */
  | { t: 'caminho'; d: string; escuro?: boolean }
  /** Linha grossa de pontas redondas (cauda). */
  | { t: 'traco'; d: string; espessura: number }

/** Silhueta do cão: corpo, pescoço, cabeça, focinho, orelha caída, quatro patas e cauda. */
const CAO: Forma[] = [
  { t: 'traco', d: 'M236 84 Q262 76 270 46', espessura: 13 },
  { t: 'ret', x: 126, y: 104, w: 19, h: 78, r: 9.5 },
  { t: 'ret', x: 226, y: 104, w: 19, h: 78, r: 9.5 },
  { t: 'elipse', cx: 168, cy: 96, rx: 82, ry: 37 },
  { t: 'caminho', d: 'M78 82 L104 70 L130 108 L94 106 Z' },
  { t: 'ret', x: 102, y: 106, w: 20, h: 76, r: 10 },
  { t: 'ret', x: 202, y: 106, w: 20, h: 76, r: 10 },
  { t: 'elipse', cx: 68, cy: 62, rx: 30, ry: 28 },
  { t: 'ret', x: 20, y: 60, w: 44, h: 26, r: 13 },
  { t: 'caminho', d: 'M72 38 Q96 34 98 58 Q98 80 88 84 Q78 66 72 38 Z', escuro: true },
]

/** Silhueta do gato: corpo mais esguio, orelhas em ponta e cauda longa erguida. */
const GATO: Forma[] = [
  { t: 'traco', d: 'M238 92 Q276 92 272 50 Q270 34 258 30', espessura: 10 },
  { t: 'ret', x: 128, y: 108, w: 15, h: 74, r: 7.5 },
  { t: 'ret', x: 224, y: 108, w: 15, h: 74, r: 7.5 },
  { t: 'elipse', cx: 172, cy: 100, rx: 74, ry: 31 },
  { t: 'caminho', d: 'M82 88 L104 80 L124 110 L96 108 Z' },
  { t: 'ret', x: 108, y: 110, w: 16, h: 72, r: 8 },
  { t: 'ret', x: 204, y: 110, w: 16, h: 72, r: 8 },
  { t: 'elipse', cx: 72, cy: 72, rx: 27, ry: 24 },
  { t: 'caminho', d: 'M50 58 L52 28 L72 50 Z' },
  { t: 'caminho', d: 'M74 50 L92 30 L96 60 Z' },
]

export type EspecieMapa = 'cao' | 'gato'

export function especieDoMapa(especie: string | null | undefined): EspecieMapa {
  return especie === 'gato' ? 'gato' : 'cao'
}

export function silhueta(especie: EspecieMapa): Forma[] {
  return especie === 'gato' ? GATO : CAO
}

export const REGIOES = [
  { valor: 'orelhas', rotulo: 'Orelhas' },
  { valor: 'cabeca', rotulo: 'Cabeça' },
  { valor: 'pescoco', rotulo: 'Pescoço' },
  { valor: 'peito', rotulo: 'Peito' },
  { valor: 'dorso', rotulo: 'Dorso' },
  { valor: 'flanco', rotulo: 'Lateral do corpo' },
  { valor: 'barriga', rotulo: 'Barriga' },
  { valor: 'pata_dianteira', rotulo: 'Pata dianteira' },
  { valor: 'pata_traseira', rotulo: 'Pata traseira' },
  { valor: 'cauda', rotulo: 'Cauda' },
] as const

export type Regiao = (typeof REGIOES)[number]['valor']
export type Lado = 'esquerdo' | 'direito'

/**
 * Região do corpo em um ponto da silhueta (coordenadas da tela de desenho,
 * com o pet olhando para a esquerda). Faixas simples que cobrem a tela
 * inteira: todo toque cai em alguma região.
 */
export function regiaoDoPonto(x: number, y: number): Regiao {
  if (x >= 240 && y < 100) return 'cauda'
  if (x < 104) {
    if (y < 46) return 'orelhas'
    if (y < 100) return 'cabeca'
    return 'pata_dianteira'
  }
  if (x < 124 && y < 104) return 'pescoco'
  if (y >= 122) return x < 165 ? 'pata_dianteira' : x >= 195 ? 'pata_traseira' : 'barriga'
  if (y >= 108 && x >= 150 && x < 200) return 'barriga'
  if (y < 84) return 'dorso'
  if (x < 150) return 'peito'
  return 'flanco'
}

/** "Pata dianteira, lado direito". */
export function rotuloRegiao(regiao: string, lado: Lado): string {
  const nome = REGIOES.find((r) => r.valor === regiao)?.rotulo ?? 'Corpo'
  return `${nome}, lado ${lado}`
}

const limitar = (n: number, max: number) => Math.round(Math.max(0, Math.min(max, n)) * 10) / 10

/**
 * Toque na tela (em pontos do desenho exibido) -> ponto guardado. O lado
 * direito é mostrado espelhado, então o x volta para a silhueta canônica.
 */
export function pontoDoToque(toqueX: number, toqueY: number, larguraExibida: number, lado: Lado): { x: number; y: number } {
  const escala = MAPA.largura / Math.max(larguraExibida, 1)
  const x = limitar(toqueX * escala, MAPA.largura)
  return { x: lado === 'direito' ? limitar(MAPA.largura - x, MAPA.largura) : x, y: limitar(toqueY * escala, MAPA.altura) }
}

/** Ponto guardado -> posição no desenho exibido (espelha no lado direito). */
export function posicaoNoDesenho(ponto: { x: number; y: number }, lado: Lado): { x: number; y: number } {
  return { x: lado === 'direito' ? MAPA.largura - ponto.x : ponto.x, y: ponto.y }
}

export const TIPOS_MARCACAO = [
  { valor: 'ferida', rotulo: 'Ferida' },
  { valor: 'coceira', rotulo: 'Coceira' },
  { valor: 'nodulo', rotulo: 'Nódulo ou caroço' },
  { valor: 'lesao', rotulo: 'Lesão de pele' },
  { valor: 'queda_pelo', rotulo: 'Falha de pelo' },
  { valor: 'outro', rotulo: 'Outro' },
] as const

export type TipoMarcacao = (typeof TIPOS_MARCACAO)[number]['valor']

export const rotuloTipo = (tipo: string): string => TIPOS_MARCACAO.find((t) => t.valor === tipo)?.rotulo ?? 'Marcação'

/** Linha de public.marcacoes_corpo. */
export type Marcacao = {
  id: string
  pet_id: string
  lado: Lado
  x: number
  y: number
  regiao: string
  tipo: string
  descricao: string | null
  /** 'YYYY-MM-DD' em que o tutor notou. */
  notada_em: string
  resolvida_em: string | null
  criado_em: string
}

/** Linha de public.marcacao_registros: um acompanhamento da marcação. */
export type RegistroMarcacao = {
  id: string
  marcacao_id: string
  pet_id: string
  /** 'YYYY-MM-DD'. */
  data: string
  tamanho_mm: number | null
  observacao: string | null
  foto_path: string | null
  criado_por?: string | null
}

export const LIMITE_DESCRICAO_MARCACAO = 200
export const LIMITE_OBSERVACAO_MARCACAO = 500
export const TAMANHO_MAXIMO_MM = 500

/** "12" ou "12,5" -> milímetros. Vazio = null; inválido = undefined. */
export function lerTamanho(bruto: string): number | null | undefined {
  const texto = bruto.trim().replace(',', '.')
  if (!texto) return null
  if (!/^\d{1,3}(\.\d)?$/.test(texto)) return undefined
  const valor = Number(texto)
  return valor > 0 && valor <= TAMANHO_MAXIMO_MM ? valor : undefined
}

/** 12 -> "12 mm"; 25 -> "2,5 cm". */
export function formatarTamanho(mm: number): string {
  const arredondar = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',')
  return mm >= 20 ? `${arredondar(mm / 10)} cm` : `${arredondar(mm)} mm`
}

/** Mensagem do problema, ou null quando o acompanhamento pode ser salvo. */
export function validarRegistroMarcacao(r: { data: string; tamanho_mm: number | null; observacao: string | null; temFoto: boolean }, hoje: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.data)) return 'Confira a data.'
  if (r.data > hoje) return 'A data não pode estar no futuro.'
  if ((r.observacao?.length ?? 0) > LIMITE_OBSERVACAO_MARCACAO) return `A anotação pode ter até ${LIMITE_OBSERVACAO_MARCACAO} caracteres.`
  if (r.tamanho_mm == null && !r.observacao?.trim() && !r.temFoto) return 'Informe o tamanho, uma anotação ou uma foto.'
  return null
}

/** Acompanhamentos em ordem cronológica (mesmo dia: ordem de chegada). */
export function emOrdem(registros: RegistroMarcacao[]): RegistroMarcacao[] {
  return registros.map((r, i) => ({ r, i })).sort((a, b) => a.r.data.localeCompare(b.r.data) || a.i - b.i).map((x) => x.r)
}

const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000)

export type EvolucaoMarcacao = {
  /** Dias desde que o tutor notou (até hoje, ou até resolver). */
  dias: number
  fotos: number
  primeiroTamanho: number | null
  ultimoTamanho: number | null
  /** Frase factual da medida: "De 8 mm para 12 mm em 14 dias". Null com menos de duas medidas. */
  medida: string | null
}

/** Resumo factual da marcação: tempo, fotos e a primeira e a última medida. */
export function evolucao(marcacao: Pick<Marcacao, 'notada_em' | 'resolvida_em'>, registros: RegistroMarcacao[], hoje: string): EvolucaoMarcacao {
  const medidos = emOrdem(registros).filter((r) => r.tamanho_mm != null)
  const primeiro = medidos[0] ?? null
  const ultimo = medidos.length > 1 ? medidos[medidos.length - 1]! : null
  const intervalo = primeiro && ultimo ? diasEntre(primeiro.data, ultimo.data) : 0
  return {
    dias: Math.max(0, diasEntre(marcacao.notada_em, marcacao.resolvida_em ?? hoje)),
    fotos: registros.filter((r) => r.foto_path).length,
    primeiroTamanho: primeiro?.tamanho_mm ?? null,
    ultimoTamanho: (ultimo ?? primeiro)?.tamanho_mm ?? null,
    medida:
      primeiro && ultimo
        ? `De ${formatarTamanho(primeiro.tamanho_mm!)} para ${formatarTamanho(ultimo.tamanho_mm!)} em ${intervalo} ${intervalo === 1 ? 'dia' : 'dias'}`
        : null,
  }
}

/** Barras do gráfico de tamanho: as 6 medidas mais recentes, todas na mesma unidade. */
export function barrasDeTamanho(registros: RegistroMarcacao[]): { titulo: string; itens: { id: string; valor: number; texto: string; rotulo: string }[] } {
  const medidos = emOrdem(registros).filter((r) => r.tamanho_mm != null).slice(-6)
  const emCm = medidos.some((r) => r.tamanho_mm! >= 20)
  return {
    titulo: emCm ? 'Tamanho (cm)' : 'Tamanho (mm)',
    itens: medidos.map((r) => ({
      id: r.id,
      valor: r.tamanho_mm!,
      texto: String(Math.round((r.tamanho_mm! / (emCm ? 10 : 1)) * 10) / 10).replace('.', ','),
      rotulo: r.data.split('-').slice(1).reverse().join('/'),
    })),
  }
}

/** "Notada hoje", "há 1 dia", "há 12 dias". */
export function haQuantoTempo(dias: number): string {
  return dias === 0 ? 'hoje' : dias === 1 ? 'há 1 dia' : `há ${dias} dias`
}

/** Fotos da marcação em ordem cronológica, para o comparador. */
export function fotosDaMarcacao(registros: RegistroMarcacao[]): (RegistroMarcacao & { foto_path: string })[] {
  return emOrdem(registros).filter((r): r is RegistroMarcacao & { foto_path: string } => Boolean(r.foto_path))
}

/** Par inicial do comparador: a primeira e a última foto. Null com menos de duas. */
export function parInicial(fotos: { id: string }[]): { antes: string; depois: string } | null {
  if (fotos.length < 2) return null
  return { antes: fotos[0]!.id, depois: fotos[fotos.length - 1]!.id }
}

export const AVISO_MAPA =
  'O mapa guarda o que você observou e mediu, para mostrar ao veterinário. Ele não avalia a lesão nem diz se é grave. Nódulo novo, ferida que não fecha ou que cresce pede consulta.'
