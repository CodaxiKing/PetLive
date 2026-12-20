/**
 * Meta calórica, dieta terapêutica e alimentação natural (plano do
 * profissional). O app só guarda e soma o que foi definido: a meta e as
 * calorias de cada alimento vêm do veterinário ou da embalagem.
 * Arquivo sem Supabase nem React Native.
 */

export const ABORDAGENS = [
  { valor: 'racao', rotulo: 'Ração' },
  { valor: 'natural', rotulo: 'Alimentação natural' },
  { valor: 'mista', rotulo: 'Ração e natural' },
] as const
export type Abordagem = (typeof ABORDAGENS)[number]['valor']
export const rotuloAbordagem = (v: string) => ABORDAGENS.find((a) => a.valor === v)?.rotulo ?? 'Alimentação'

export const TIPOS_PROFISSIONAL = [
  { valor: 'veterinario', rotulo: 'Veterinário' },
  { valor: 'nutricionista', rotulo: 'Nutricionista veterinário' },
  { valor: 'outro', rotulo: 'Outro profissional' },
] as const
export type TipoProfissional = (typeof TIPOS_PROFISSIONAL)[number]['valor']
export const rotuloProfissional = (v: string) => TIPOS_PROFISSIONAL.find((t) => t.valor === v)?.rotulo ?? 'Profissional'

/** Exemplos para o campo de dieta terapêutica (o tutor escreve o que o veterinário disse). */
export const DIETAS_COMUNS = ['Renal', 'Hipoalergênica', 'Controle de peso', 'Gastrointestinal', 'Urinária', 'Diabetes', 'Cardíaca', 'Articular']

/** Linha de public.dietas_pet. */
export type Dieta = {
  id: string
  pet_id: string
  abordagem: Abordagem
  kcal_dia: number | null
  dieta_terapeutica: string | null
  profissional: string
  tipo_profissional: TipoProfissional
  orientacoes: string | null
  /** 'AAAA-MM-DD'. */
  inicio: string
  revisar_em: string | null
  ativo: boolean
  encerrada_em: string | null
}

export type DietaRascunho = {
  abordagem: Abordagem
  kcal: string
  dieta: string
  profissional: string
  tipoProfissional: TipoProfissional
  orientacoes: string
  inicio: string
  revisarEm: string
}

export type DietaPronta = Pick<Dieta, 'abordagem' | 'kcal_dia' | 'dieta_terapeutica' | 'profissional' | 'tipo_profissional' | 'orientacoes' | 'inicio' | 'revisar_em'>

const DATA = /^\d{4}-\d{2}-\d{2}$/
const limpo = (t: string) => t.trim().replace(/\s+/g, ' ')

/** Confere o formulário; devolve a dieta pronta para gravar ou a mensagem do erro. */
export function validarDieta(r: DietaRascunho): { ok: true; dieta: DietaPronta } | { ok: false; erro: string } {
  const profissional = limpo(r.profissional)
  if (!profissional) return { ok: false, erro: 'Informe quem definiu a dieta (nome do veterinário ou profissional).' }
  if (profissional.length > 80) return { ok: false, erro: 'O nome do profissional pode ter até 80 letras.' }
  let kcal: number | null = null
  if (r.kcal.trim()) {
    kcal = Number(r.kcal.replace(',', '.'))
    if (!Number.isFinite(kcal) || kcal < 20 || kcal > 10000) return { ok: false, erro: 'A meta precisa ficar entre 20 e 10.000 kcal por dia.' }
    kcal = Math.round(kcal)
  }
  const dieta = limpo(r.dieta) || null
  if (dieta && dieta.length > 80) return { ok: false, erro: 'O nome da dieta pode ter até 80 letras.' }
  const orientacoes = r.orientacoes.trim() || null
  if (orientacoes && orientacoes.length > 2000) return { ok: false, erro: 'As orientações podem ter até 2.000 letras.' }
  if (kcal === null && !dieta && !orientacoes && r.abordagem === 'racao') {
    return { ok: false, erro: 'Informe a meta de calorias, a dieta ou as orientações do profissional.' }
  }
  if (!DATA.test(r.inicio)) return { ok: false, erro: 'Data de início inválida.' }
  const revisar = r.revisarEm.trim() || null
  if (revisar && (!DATA.test(revisar) || revisar < r.inicio)) return { ok: false, erro: 'A data de revisão precisa ser depois do início.' }
  return {
    ok: true,
    dieta: { abordagem: r.abordagem, kcal_dia: kcal, dieta_terapeutica: dieta, profissional, tipo_profissional: r.tipoProfissional, orientacoes, inicio: r.inicio, revisar_em: revisar },
  }
}

type AlimentoKcal = { id: string; kcal_por_100g?: number | null; kcal_por_unidade?: number | null }
type Servida = { alimento_id: string | null; quantidade: number | null; unidade: string | null; comeu: string | null }

/**
 * Calorias de uma porção: em gramas (ou ml) usa as kcal por 100 g; nas
 * outras unidades, as kcal por unidade. Null quando falta o dado.
 */
export function kcalDaPorcao(alimento: AlimentoKcal | undefined, quantidade: number | null, unidade: string | null): number | null {
  if (!alimento || quantidade == null || !unidade || quantidade <= 0) return null
  if (unidade === 'g' || unidade === 'ml') return alimento.kcal_por_100g ? (quantidade * alimento.kcal_por_100g) / 100 : null
  return alimento.kcal_por_unidade ? quantidade * alimento.kcal_por_unidade : null
}

/** Quanto do servido conta: comeu tudo (ou não anotado) conta inteiro, parte conta metade, nada não conta. */
const FATOR_COMEU: Record<string, number> = { tudo: 1, parte: 0.5, nada: 0 }

/**
 * Soma estimada das calorias servidas no dia. `semDado` conta o que foi
 * servido sem calorias cadastradas, para a tela avisar que a soma é parcial.
 */
export function kcalDoDia(servidas: Servida[], alimentos: AlimentoKcal[]): { kcal: number; semDado: number } {
  const porId = new Map(alimentos.map((a) => [a.id, a]))
  let kcal = 0
  let semDado = 0
  for (const s of servidas) {
    const fator = s.comeu ? (FATOR_COMEU[s.comeu] ?? 1) : 1
    if (fator === 0) continue
    const valor = kcalDaPorcao(s.alimento_id ? porId.get(s.alimento_id) : undefined, s.quantidade, s.unidade)
    if (valor == null) semDado += 1
    else kcal += valor * fator
  }
  return { kcal: Math.round(kcal), semDado }
}

export type SituacaoMeta = 'abaixo' | 'perto' | 'na_meta' | 'acima'

/** Situação do dia em relação à meta (até 90% abaixo, até 105% na meta, acima disso passou). */
export function situacaoMeta(kcal: number, meta: number): { situacao: SituacaoMeta; porcentagem: number } {
  const porcentagem = meta > 0 ? Math.round((kcal / meta) * 100) : 0
  const situacao: SituacaoMeta = porcentagem > 105 ? 'acima' : porcentagem >= 95 ? 'na_meta' : porcentagem >= 75 ? 'perto' : 'abaixo'
  return { situacao, porcentagem }
}

export const TEXTO_SITUACAO: Record<SituacaoMeta, string> = {
  abaixo: 'Abaixo da meta até agora',
  perto: 'Perto da meta',
  na_meta: 'Dentro da meta',
  acima: 'Passou da meta de hoje',
}

/** Dieta para revisar com o profissional: a data de revisão chegou. */
export function revisaoVencida(dieta: Pick<Dieta, 'revisar_em'>, hoje: string): boolean {
  return Boolean(dieta.revisar_em && dieta.revisar_em <= hoje)
}

/** Lê as kcal digitadas no cadastro do alimento ("" = não informado). */
export function lerKcal(texto: string, max: number): { ok: true; valor: number | null } | { ok: false } {
  const t = texto.trim().replace(',', '.')
  if (!t) return { ok: true, valor: null }
  const n = Number(t)
  if (!Number.isFinite(n) || n <= 0 || n > max) return { ok: false }
  return { ok: true, valor: Math.round(n * 10) / 10 }
}
