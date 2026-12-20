/**
 * Fitness do pet: escore de condição corporal (escala de 1 a 9, a mais
 * usada por veterinários), atividades do dia e meta de atividade que
 * respeita as limitações clínicas. O app só organiza: a meta e as
 * limitações vêm do veterinário. Arquivo sem Supabase nem React Native.
 */

export type FaixaEscore = 'magro' | 'ideal' | 'acima' | 'obeso'

/** Guia visual do escore: o que ver e sentir em cada nota. */
export const GUIA_ESCORE: { escore: number; faixa: FaixaEscore; nome: string; costelas: string; cintura: string }[] = [
  { escore: 1, faixa: 'magro', nome: 'Muito magro', costelas: 'Costelas, coluna e ossos do quadril aparecem de longe, sem gordura.', cintura: 'Cintura e barriga muito marcadas; perda de músculo.' },
  { escore: 2, faixa: 'magro', nome: 'Magro demais', costelas: 'Costelas e coluna bem visíveis, sem gordura ao toque.', cintura: 'Cintura muito marcada.' },
  { escore: 3, faixa: 'magro', nome: 'Magro', costelas: 'Costelas fáceis de sentir e podem aparecer; quase sem gordura.', cintura: 'Cintura bem visível de cima; barriga recolhida.' },
  { escore: 4, faixa: 'ideal', nome: 'Ideal (no limite magro)', costelas: 'Costelas fáceis de sentir, com pouca gordura por cima.', cintura: 'Cintura visível de cima; barriga recolhida de lado.' },
  { escore: 5, faixa: 'ideal', nome: 'Ideal', costelas: 'Costelas sentidas sem pressão, cobertas por uma camada fina de gordura.', cintura: 'Cintura visível atrás das costelas; barriga sobe em direção às patas de trás.' },
  { escore: 6, faixa: 'acima', nome: 'Um pouco acima', costelas: 'Costelas sentidas com leve pressão; gordura um pouco maior.', cintura: 'Cintura dá para ver, mas pouco marcada.' },
  { escore: 7, faixa: 'acima', nome: 'Acima do peso', costelas: 'Difícil sentir as costelas; gordura na base da cauda e no lombo.', cintura: 'Cintura quase sumiu; barriga pode estar arredondada.' },
  { escore: 8, faixa: 'obeso', nome: 'Obeso', costelas: 'Costelas não são sentidas sem muita pressão; muita gordura no lombo.', cintura: 'Sem cintura; barriga caída.' },
  { escore: 9, faixa: 'obeso', nome: 'Muito obeso', costelas: 'Muita gordura no peito, coluna e base da cauda.', cintura: 'Sem cintura; barriga bem distendida.' },
]

export const TEXTO_FAIXA: Record<FaixaEscore, string> = {
  magro: 'Abaixo do ideal: converse com o veterinário sobre alimentação e saúde.',
  ideal: 'Na faixa ideal. Continue acompanhando.',
  acima: 'Acima do ideal: vale ajustar comida, petiscos e atividade com o veterinário.',
  obeso: 'Bem acima do ideal: procure o veterinário para um plano seguro de perda de peso.',
}

export const guiaDoEscore = (escore: number) => GUIA_ESCORE.find((g) => g.escore === escore) ?? null

/** Tendência entre a avaliação mais nova e a anterior (lista do mais novo ao mais antigo). */
export function tendenciaEscore(lista: { escore: number }[]): 'subiu' | 'desceu' | 'igual' | null {
  if (lista.length < 2) return null
  const [atual, anterior] = lista
  return atual.escore > anterior.escore ? 'subiu' : atual.escore < anterior.escore ? 'desceu' : 'igual'
}

export const TIPOS_ATIVIDADE = [
  { valor: 'passeio', rotulo: 'Passeio' },
  { valor: 'brincadeira', rotulo: 'Brincadeira' },
  { valor: 'corrida', rotulo: 'Corrida' },
  { valor: 'natacao', rotulo: 'Natação' },
  { valor: 'faro', rotulo: 'Jogo de faro' },
  { valor: 'caca', rotulo: 'Caça com varinha' },
  { valor: 'agility', rotulo: 'Agility' },
  { valor: 'fisioterapia', rotulo: 'Fisioterapia' },
  { valor: 'outro', rotulo: 'Outra' },
] as const
export type TipoAtividade = (typeof TIPOS_ATIVIDADE)[number]['valor']
export const rotuloAtividade = (v: string) => TIPOS_ATIVIDADE.find((t) => t.valor === v)?.rotulo ?? 'Atividade'

export const INTENSIDADES = [
  { valor: 'leve', rotulo: 'Leve' },
  { valor: 'moderada', rotulo: 'Moderada' },
  { valor: 'intensa', rotulo: 'Intensa' },
] as const
export type Intensidade = (typeof INTENSIDADES)[number]['valor']
const NIVEL: Record<Intensidade, number> = { leve: 0, moderada: 1, intensa: 2 }

/** Atividades que fazem sentido para a espécie (gato: brincadeira, caça, faro). */
export function atividadesDaEspecie(especie: 'cao' | 'gato') {
  return especie === 'gato' ? TIPOS_ATIVIDADE.filter((t) => ['brincadeira', 'caca', 'faro', 'fisioterapia', 'outro'].includes(t.valor)) : TIPOS_ATIVIDADE.filter((t) => t.valor !== 'caca')
}

/**
 * Condições que pedem cuidado com exercício. Com uma delas ativa, a tela
 * avisa para combinar a meta com o veterinário e sugere intensidade leve.
 */
export const CONDICOES_LIMITANTES: Record<string, string> = {
  artrite_artrose: 'artrite ou artrose',
  displasia: 'displasia',
  cardiaca: 'problema cardíaco',
  obesidade: 'obesidade',
  epilepsia: 'epilepsia',
  doenca_renal: 'doença renal',
  diabetes: 'diabetes',
}

export function limitacoesDoPet(condicoes: string[]): string[] {
  return condicoes.filter((c) => c in CONDICOES_LIMITANTES).map((c) => CONDICOES_LIMITANTES[c])
}

export type Meta = { minutos_dia: number; intensidade_max: Intensidade; limitacoes: string | null; definida_por: string | null }
type Atividade = { dia: string; minutos: number; intensidade: Intensidade }

/** Minutos do dia e se alguma atividade passou da intensidade máxima da meta. */
export function resumoDoDia(atividades: Atividade[], dia: string, meta: Meta | null): { minutos: number; porcentagem: number | null; acimaDaIntensidade: boolean } {
  const doDia = atividades.filter((a) => a.dia === dia)
  const minutos = doDia.reduce((s, a) => s + a.minutos, 0)
  return {
    minutos,
    porcentagem: meta ? Math.round((minutos / meta.minutos_dia) * 100) : null,
    acimaDaIntensidade: meta ? doDia.some((a) => NIVEL[a.intensidade] > NIVEL[meta.intensidade_max]) : false,
  }
}

/** Minutos por dia nos últimos `dias` dias (do mais antigo ao mais novo). */
export function minutosPorDia(atividades: Atividade[], dias: string[]): number[] {
  return dias.map((d) => atividades.filter((a) => a.dia === d).reduce((s, a) => s + a.minutos, 0))
}

/** Confere a meta digitada. */
export function validarMeta(minutos: string, intensidade: Intensidade, limitacoes: string, definidaPor: string): { ok: true; meta: Meta } | { ok: false; erro: string } {
  const n = Number(minutos.trim())
  if (!Number.isInteger(n) || n < 5 || n > 600) return { ok: false, erro: 'A meta fica entre 5 e 600 minutos por dia.' }
  const lim = limitacoes.trim() || null
  if (lim && lim.length > 300) return { ok: false, erro: 'As limitações podem ter até 300 letras.' }
  const quem = definidaPor.trim().replace(/\s+/g, ' ') || null
  if (quem && quem.length > 80) return { ok: false, erro: 'O nome pode ter até 80 letras.' }
  return { ok: true, meta: { minutos_dia: n, intensidade_max: intensidade, limitacoes: lim, definida_por: quem } }
}
