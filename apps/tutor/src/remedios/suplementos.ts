/**
 * Central de suplementação: categorias, formulário e contas de estoque.
 * Arquivo sem dependências (nem Supabase nem React Native) para ser testado
 * direto. O app registra a dose indicada pelo veterinário e nunca sugere uma.
 */

export type CategoriaSuplemento =
  | 'pele_pelagem'
  | 'articulacoes'
  | 'intestinal'
  | 'nutricional'
  | 'renal'
  | 'comportamental'
  | 'cognitiva'
  | 'suporte'

export const CATEGORIAS_SUPLEMENTO: { valor: CategoriaSuplemento; rotulo: string; exemplo: string }[] = [
  { valor: 'pele_pelagem', rotulo: 'Pele e pelagem', exemplo: 'Ômega 3' },
  { valor: 'articulacoes', rotulo: 'Articulações', exemplo: 'Condroitina e glucosamina' },
  { valor: 'intestinal', rotulo: 'Saúde intestinal', exemplo: 'Probióticos e prebióticos' },
  { valor: 'nutricional', rotulo: 'Vitaminas e minerais', exemplo: 'Polivitamínico' },
  { valor: 'renal', rotulo: 'Saúde renal', exemplo: 'Indicados pelo veterinário' },
  { valor: 'comportamental', rotulo: 'Comportamento', exemplo: 'Calmantes' },
  { valor: 'cognitiva', rotulo: 'Cognição', exemplo: 'Para pets idosos' },
  { valor: 'suporte', rotulo: 'Suporte nutricional', exemplo: 'Necessidades específicas' },
]

export const ROTULO_CATEGORIA = Object.fromEntries(CATEGORIAS_SUPLEMENTO.map((c) => [c.valor, c.rotulo])) as Record<CategoriaSuplemento, string>

export const UNIDADES_ESTOQUE = ['cápsulas', 'comprimidos', 'ml', 'g', 'sachês', 'gotas'] as const

export const AVISO_SUPLEMENTO =
  'Use a dose e a frequência indicadas pelo veterinário. O PetLive organiza a rotina e não recomenda suplementos nem dosagens.'

/** Campos de estoque de uma linha de public.medications. */
export type Estoque = {
  estoque_unidade?: string | null
  estoque_atual?: number | null
  embalagem_qtd?: number | null
  qtd_por_dose?: number | null
  custo_centavos?: number | null
  estoque_aviso_dias?: number | null
  horarios: string[]
}

const p2 = (n: number) => String(n).padStart(2, '0')

function somarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.split('-').map(Number)
  const data = new Date(Date.UTC(a, m - 1, d + dias))
  return `${data.getUTCFullYear()}-${p2(data.getUTCMonth() + 1)}-${p2(data.getUTCDate())}`
}

/** "1,5" ou "1.5" -> 1.5. Vazio = null; inválido (ou zero, quando `positivo`) = undefined. */
export function lerQuantidade(bruto: string, positivo = true): number | null | undefined {
  const texto = bruto.trim().replace(',', '.')
  if (!texto) return null
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(texto)) return undefined
  const valor = Number(texto)
  return positivo && valor === 0 ? undefined : valor
}

/** "89,90" -> 8990 centavos. Vazio = null; inválido = undefined. */
export function lerPreco(bruto: string): number | null | undefined {
  const texto = bruto.trim().replace(/^R\$\s*/i, '').replace(/\./g, '').replace(',', '.')
  if (!texto) return null
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(texto)) return undefined
  return Math.round(Number(texto) * 100)
}

/** 1.5 -> "1,5"; 20 -> "20". */
export function formatarQuantidade(valor: number): string {
  return String(Math.round(valor * 100) / 100).replace('.', ',')
}

export type PrevisaoEstoque = {
  /** Dias inteiros que o estoque cobre no ritmo das doses do dia. */
  dias: number
  /** Último dia coberto, 'YYYY-MM-DD'. Com 0 dias, é ontem: hoje já não fecha. */
  ultimoDia: string
  /** Chegou na antecedência do aviso de reposição. */
  baixo: boolean
  acabou: boolean
  consumoDia: number
}

/** Previsão de término. Null quando o item não controla estoque ou não tem horários. */
export function previsaoEstoque(e: Estoque, hoje: string): PrevisaoEstoque | null {
  if (e.estoque_atual == null || e.qtd_por_dose == null || !(e.qtd_por_dose > 0) || e.horarios.length === 0) return null
  const consumoDia = e.qtd_por_dose * e.horarios.length
  const dias = Math.floor(e.estoque_atual / consumoDia)
  return {
    dias,
    ultimoDia: somarDias(hoje, dias - 1),
    baixo: dias <= (e.estoque_aviso_dias ?? 7),
    acabou: e.estoque_atual < e.qtd_por_dose,
    consumoDia,
  }
}

/** "Dura cerca de 12 dias", "Dura só mais 1 dia", "Acabou". */
export function textoPrevisao(p: PrevisaoEstoque): string {
  if (p.acabou) return 'Acabou'
  if (p.dias === 0) return 'Não cobre o dia de hoje'
  if (p.dias === 1) return 'Dura só mais 1 dia'
  return `Dura cerca de ${p.dias} dias`
}

/** "18 de 60 cápsulas" (ou "18 cápsulas" sem o tamanho da embalagem). */
export function textoEstoque(e: Estoque): string | null {
  if (e.estoque_atual == null) return null
  const unidade = e.estoque_unidade ?? 'unidades'
  return e.embalagem_qtd != null && e.estoque_atual <= e.embalagem_qtd
    ? `${formatarQuantidade(e.estoque_atual)} de ${formatarQuantidade(e.embalagem_qtd)} ${unidade}`
    : `${formatarQuantidade(e.estoque_atual)} ${unidade}`
}

/** Fração do estoque em relação à embalagem (0 a 1), para a barra. Null sem embalagem. */
export function fracaoEstoque(e: Estoque): number | null {
  if (e.estoque_atual == null || e.embalagem_qtd == null || !(e.embalagem_qtd > 0)) return null
  return Math.max(0, Math.min(1, e.estoque_atual / e.embalagem_qtd))
}

/** Custo de 30 dias no ritmo atual, em centavos. Null sem preço ou sem consumo. */
export function custoMensalCentavos(e: Estoque): number | null {
  if (e.custo_centavos == null || e.embalagem_qtd == null || e.qtd_por_dose == null || e.horarios.length === 0) return null
  if (!(e.embalagem_qtd > 0)) return null
  return Math.round((e.custo_centavos / e.embalagem_qtd) * e.qtd_por_dose * e.horarios.length * 30)
}

/** O que o tutor digita no cadastro. Números ainda como texto. */
export type SuplementoForm = {
  nome: string
  categoria: CategoriaSuplemento | null
  dose: string
  prescritoPor: string
  frequencia: string
  horarios: string[]
  /** Dias de uso; null = contínuo. */
  duracaoDias: number | null
  controlarEstoque: boolean
  unidade: string
  embalagem: string
  estoque: string
  porDose: string
  preco: string
  /** Código de barras lido da embalagem (opcional). */
  codigoBarras?: string | null
}

export const SUPLEMENTO_FORM_VAZIO: SuplementoForm = {
  nome: '',
  categoria: null,
  dose: '',
  prescritoPor: '',
  frequencia: '1x ao dia',
  horarios: ['08:00'],
  duracaoDias: null,
  controlarEstoque: true,
  unidade: 'cápsulas',
  embalagem: '',
  estoque: '',
  porDose: '1',
  preco: '',
}

export type RegistroSuplemento = {
  pet_id: string
  tipo: 'suplemento'
  nome: string
  categoria: CategoriaSuplemento
  dose: string
  prescrito_por: string | null
  frequencia: string
  horarios: string[]
  inicio: string
  fim: string | null
  estoque_unidade: string | null
  embalagem_qtd: number | null
  estoque_atual: number | null
  qtd_por_dose: number | null
  custo_centavos: number | null
  foto_path: string | null
  codigo_barras?: string | null
}

/**
 * Confere o cadastro e monta a linha de public.medications. Devolve a
 * mensagem do primeiro problema ou o registro pronto. Sem "quanto tem agora",
 * o estoque começa com a embalagem cheia.
 */
export function montarSuplemento(form: SuplementoForm, petId: string, hoje: string, fotoPath: string | null = null): { erro: string } | { registro: RegistroSuplemento } {
  const nome = form.nome.trim()
  if (!nome || nome.length > 80) return { erro: 'Informe o nome do suplemento (até 80 caracteres).' }
  if (!form.categoria) return { erro: 'Escolha a categoria do suplemento.' }
  const dose = form.dose.trim()
  if (!dose || dose.length > 60) return { erro: 'Informe a dose indicada pelo veterinário, como "1 cápsula" ou "2 ml".' }
  if (form.prescritoPor.trim().length > 80) return { erro: 'O nome de quem indicou pode ter até 80 caracteres.' }
  if (form.horarios.length === 0) return { erro: 'Adicione ao menos um horário.' }

  let estoque: Pick<RegistroSuplemento, 'estoque_unidade' | 'embalagem_qtd' | 'estoque_atual' | 'qtd_por_dose' | 'custo_centavos'> = {
    estoque_unidade: null,
    embalagem_qtd: null,
    estoque_atual: null,
    qtd_por_dose: null,
    custo_centavos: null,
  }
  if (form.controlarEstoque) {
    const embalagem = lerQuantidade(form.embalagem)
    if (embalagem == null) return { erro: 'Informe quanto vem na embalagem, como 60 ou 120.' }
    const porDose = lerQuantidade(form.porDose)
    if (porDose == null) return { erro: 'Informe quanto é usado em cada dose, como 1 ou 0,5.' }
    const atual = lerQuantidade(form.estoque, false)
    if (atual === undefined) return { erro: 'Informe quanto tem agora com um número, como 45.' }
    const preco = lerPreco(form.preco)
    if (preco === undefined) return { erro: 'Informe o preço da embalagem como 89,90.' }
    estoque = {
      estoque_unidade: form.unidade.trim().slice(0, 20) || 'unidades',
      embalagem_qtd: embalagem,
      estoque_atual: atual ?? embalagem,
      qtd_por_dose: porDose,
      custo_centavos: preco,
    }
  }

  return {
    registro: {
      pet_id: petId,
      tipo: 'suplemento',
      nome,
      categoria: form.categoria,
      dose,
      prescrito_por: form.prescritoPor.trim() || null,
      frequencia: form.frequencia,
      horarios: [...new Set(form.horarios)].sort(),
      inicio: hoje,
      fim: form.duracaoDias ? somarDias(hoje, form.duracaoDias - 1) : null,
      ...estoque,
      foto_path: fotoPath,
      ...(form.codigoBarras ? { codigo_barras: form.codigoBarras } : {}),
    },
  }
}

/** Código lido pela câmera, limpo; null quando não parece um código de produto. */
export function limparCodigoBarras(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  const limpo = valor.trim()
  return /^[0-9A-Za-z.\-]{4,40}$/.test(limpo) ? limpo : null
}

export type ProdutoConhecido = {
  nome: string
  categoria: string | null
  estoque_unidade: string | null
  embalagem_qtd: number | null
  qtd_por_dose: number | null
}

/**
 * Preenche o cadastro com um produto que a conta já usou. Nunca preenche a
 * dose nem quem indicou: isso vem do veterinário, para este pet.
 */
export function formComProduto(form: SuplementoForm, codigo: string, produto: ProdutoConhecido | null): SuplementoForm {
  if (!produto) return { ...form, codigoBarras: codigo }
  const categoria = CATEGORIAS_SUPLEMENTO.find((c) => c.valor === produto.categoria)?.valor ?? form.categoria
  const decimal = (n: number | null) => (n == null ? '' : String(n).replace('.', ','))
  return {
    ...form,
    codigoBarras: codigo,
    nome: produto.nome.slice(0, 80),
    categoria,
    ...(produto.embalagem_qtd != null
      ? { controlarEstoque: true, unidade: produto.estoque_unidade || form.unidade, embalagem: decimal(produto.embalagem_qtd), porDose: decimal(produto.qtd_por_dose) || form.porDose }
      : {}),
  }
}

/** Estoque depois de repor: soma a quantidade ao que ainda tem. Null se a quantidade for inválida. */
export function estoqueReposto(atual: number | null | undefined, quantidade: string): number | null {
  const soma = lerQuantidade(quantidade)
  if (soma == null) return null
  return Math.round(((atual ?? 0) + soma) * 100) / 100
}
