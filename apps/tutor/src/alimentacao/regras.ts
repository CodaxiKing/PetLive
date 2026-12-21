/**
 * Alimentação do pet: alimentos cadastrados, plano de refeições, o que foi
 * servido no dia e restrições alimentares. O app guarda o que o tutor e o
 * veterinário definiram; não calcula porção nem recomenda dieta.
 * Arquivo sem Supabase nem React Native.
 */

export const TIPOS_ALIMENTO = [
  { valor: 'racao_seca', rotulo: 'Ração seca' },
  { valor: 'racao_umida', rotulo: 'Ração úmida' },
  { valor: 'natural', rotulo: 'Alimentação natural' },
  { valor: 'petisco', rotulo: 'Petisco' },
  { valor: 'outro', rotulo: 'Outro' },
] as const
export type TipoAlimento = (typeof TIPOS_ALIMENTO)[number]['valor']
export const rotuloTipoAlimento = (tipo: string) => TIPOS_ALIMENTO.find((t) => t.valor === tipo)?.rotulo ?? 'Alimento'

export const UNIDADES = [
  { valor: 'g', rotulo: 'g', um: 'g', varios: 'g' },
  { valor: 'xicara', rotulo: 'xícara', um: 'xícara', varios: 'xícaras' },
  { valor: 'colher', rotulo: 'colher', um: 'colher', varios: 'colheres' },
  { valor: 'sache', rotulo: 'sachê', um: 'sachê', varios: 'sachês' },
  { valor: 'lata', rotulo: 'lata', um: 'lata', varios: 'latas' },
  { valor: 'unidade', rotulo: 'unidade', um: 'unidade', varios: 'unidades' },
  { valor: 'ml', rotulo: 'ml', um: 'ml', varios: 'ml' },
] as const
export type Unidade = (typeof UNIDADES)[number]['valor']

export const MOTIVOS_RESTRICAO = [
  { valor: 'alergia', rotulo: 'Alergia' },
  { valor: 'intolerancia', rotulo: 'Intolerância' },
  { valor: 'orientacao_vet', rotulo: 'Orientação do veterinário' },
  { valor: 'outro', rotulo: 'Outro motivo' },
] as const
export type MotivoRestricao = (typeof MOTIVOS_RESTRICAO)[number]['valor']
export const rotuloMotivo = (motivo: string) => MOTIVOS_RESTRICAO.find((m) => m.valor === motivo)?.rotulo ?? 'Restrição'

export const COMEU = [
  { valor: 'tudo', rotulo: 'Comeu tudo' },
  { valor: 'parte', rotulo: 'Comeu parte' },
  { valor: 'nada', rotulo: 'Não comeu' },
] as const
export type Comeu = (typeof COMEU)[number]['valor']
export const rotuloComeu = (valor: string | null) => COMEU.find((c) => c.valor === valor)?.rotulo ?? null

/** Linha de public.alimentos_pet. */
export type Alimento = {
  id: string
  pet_id: string
  nome: string
  marca: string | null
  tipo: string
  composicao: string | null
  /** Tamanho da embalagem em gramas. */
  embalagem_g: number | null
  /** Quanto ainda tem em casa, em gramas; null quando o tutor não controla. */
  estoque_g: number | null
  /** Calorias por 100 g e por unidade servida (sachê, lata, xícara...). */
  kcal_por_100g?: number | null
  kcal_por_unidade?: number | null
  ativo: boolean
}

/** Linha de public.refeicoes_plano. */
export type RefeicaoPlano = {
  id: string
  pet_id: string
  alimento_id: string
  /** 'HH:MM'. */
  horario: string
  quantidade: number
  unidade: string
  observacao: string | null
  ativo: boolean
}

/** Linha de public.refeicoes_servidas. */
export type RefeicaoServida = {
  id: string
  pet_id: string
  plano_id: string | null
  alimento_id: string | null
  alimento_nome: string
  tipo: 'refeicao' | 'petisco'
  /** Dia local 'YYYY-MM-DD' de quem serviu. */
  dia: string
  servida_em: string
  quantidade: number | null
  unidade: string | null
  comeu: string | null
  observacao: string | null
  criado_por?: string | null
}

/** Linha de public.restricoes_alimentares. */
export type Restricao = {
  id: string
  pet_id: string
  alimento: string
  motivo: string
  observacao: string | null
}

/** "150" ou "0,5" -> número positivo com até 2 casas. Vazio = null; inválido = undefined. */
export function lerQuantidade(bruto: string, max = 100000): number | null | undefined {
  const texto = bruto.trim().replace(',', '.')
  if (!texto) return null
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(texto)) return undefined
  const valor = Number(texto)
  return valor > 0 && valor <= max ? valor : undefined
}

const numero = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')

/** 150, 'g' -> "150 g"; 1.5, 'xicara' -> "1,5 xícaras". */
export function formatarQuantidade(quantidade: number | null, unidade: string | null): string {
  if (quantidade == null) return ''
  const u = UNIDADES.find((x) => x.valor === unidade)
  if (!u) return numero(quantidade)
  return `${numero(quantidade)} ${quantidade <= 1 ? u.um : u.varios}`
}

/** "8:5", "08:30:00" -> "08:30". Null se não for hora. */
export function normalizarHorario(bruto: string): string | null {
  const m = /^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/.exec(bruto.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

const limpar = (texto: string) => texto.trim().replace(/\s+/g, ' ')

export type AlimentoForm = { nome: string; marca: string; tipo: TipoAlimento | null; composicao: string; embalagem: string; estoque: string }
export const ALIMENTO_VAZIO: AlimentoForm = { nome: '', marca: '', tipo: null, composicao: '', embalagem: '', estoque: '' }
export type AlimentoPronto = {
  nome: string
  marca: string | null
  tipo: TipoAlimento
  composicao: string | null
  embalagem_g: number | null
  estoque_g: number | null
  /** Calorias da embalagem ou do profissional (meta calórica); a tela junta depois de montarAlimento. */
  kcal_por_100g?: number | null
  kcal_por_unidade?: number | null
}

/** Confere o cadastro do alimento. Embalagem e estoque são digitados em kg e guardados em gramas. */
export function montarAlimento(f: AlimentoForm): { erro: string } | { alimento: AlimentoPronto } {
  const nome = limpar(f.nome)
  if (!nome) return { erro: 'Digite o nome da ração ou do alimento.' }
  if (nome.length > 80) return { erro: 'O nome pode ter até 80 caracteres.' }
  if (!f.tipo) return { erro: 'Escolha o tipo do alimento.' }
  if (f.composicao.length > 600) return { erro: 'A composição pode ter até 600 caracteres.' }
  const kg = lerQuantidade(f.embalagem, 100)
  if (kg === undefined) return { erro: 'Digite o peso da embalagem em kg, como 10 ou 1,5.' }
  // Estoque aceita zero (acabou): por isso não passa por lerQuantidade.
  const estoqueTexto = f.estoque.trim().replace(',', '.')
  if (estoqueTexto && !/^\d{1,3}(\.\d{1,2})?$/.test(estoqueTexto)) return { erro: 'Digite quanto tem em casa em kg, como 3 ou 0,5.' }
  const estoqueKg = estoqueTexto ? Number(estoqueTexto) : null
  if (estoqueKg != null && estoqueKg > 100) return { erro: 'O estoque pode ter até 100 kg.' }
  return {
    alimento: {
      nome,
      marca: limpar(f.marca).slice(0, 60) || null,
      tipo: f.tipo,
      composicao: f.composicao.trim() || null,
      embalagem_g: kg == null ? null : Math.round(kg * 1000),
      estoque_g: estoqueKg == null ? null : Math.round(estoqueKg * 1000),
    },
  }
}

export type RefeicaoForm = { alimentoId: string | null; horario: string; quantidade: string; unidade: Unidade; observacao: string }
export const REFEICAO_VAZIA: RefeicaoForm = { alimentoId: null, horario: '', quantidade: '', unidade: 'g', observacao: '' }
export type RefeicaoPronta = { alimento_id: string; horario: string; quantidade: number; unidade: Unidade; observacao: string | null }

/** Confere uma refeição do plano. `outras` são as demais refeições ativas do pet (não repete o horário). */
export function montarRefeicao(f: RefeicaoForm, outras: Pick<RefeicaoPlano, 'horario'>[] = []): { erro: string } | { refeicao: RefeicaoPronta } {
  if (!f.alimentoId) return { erro: 'Escolha o alimento desta refeição.' }
  const horario = normalizarHorario(f.horario)
  if (!horario) return { erro: 'Digite o horário no formato HH:MM, como 07:30.' }
  if (outras.some((o) => normalizarHorario(o.horario) === horario)) return { erro: `Já existe uma refeição às ${horario}.` }
  const quantidade = lerQuantidade(f.quantidade, 5000)
  if (quantidade == null) return { erro: 'Digite a quantidade indicada pelo veterinário ou pela embalagem, como 80 ou 0,5.' }
  if (f.observacao.length > 200) return { erro: 'A observação pode ter até 200 caracteres.' }
  return { refeicao: { alimento_id: f.alimentoId, horario, quantidade, unidade: f.unidade, observacao: f.observacao.trim() || null } }
}

/** Confere uma restrição. `existentes` evita repetir o mesmo alimento (sem diferenciar maiúsculas). */
export function montarRestricao(
  alimento: string,
  motivo: MotivoRestricao | null,
  observacao: string,
  existentes: Pick<Restricao, 'alimento'>[],
): { erro: string } | { restricao: { alimento: string; motivo: MotivoRestricao; observacao: string | null } } {
  const nome = limpar(alimento)
  if (!nome) return { erro: 'Digite o alimento ou ingrediente que o pet não pode comer.' }
  if (nome.length > 80) return { erro: 'O nome pode ter até 80 caracteres.' }
  if (!motivo) return { erro: 'Escolha o motivo da restrição.' }
  if (existentes.some((r) => r.alimento.toLocaleLowerCase('pt-BR') === nome.toLocaleLowerCase('pt-BR'))) return { erro: `${nome} já está nas restrições.` }
  if (observacao.length > 200) return { erro: 'A observação pode ter até 200 caracteres.' }
  return { restricao: { alimento: nome, motivo, observacao: observacao.trim() || null } }
}

export type RefeicaoDoDia = {
  plano: RefeicaoPlano
  alimento: Alimento | null
  /** O registro de hoje desta refeição; null se ainda não foi servida. */
  servida: RefeicaoServida | null
  /** Já passou do horário e não foi servida. */
  atrasada: boolean
}

/**
 * Refeições previstas para o dia, na ordem do horário, com o que já foi
 * servido. `agora` é 'HH:MM' local; só vale para o dia de hoje.
 */
export function refeicoesDoDia(plano: RefeicaoPlano[], alimentos: Alimento[], servidas: RefeicaoServida[], dia: string, agora: string | null): RefeicaoDoDia[] {
  return plano
    .filter((p) => p.ativo)
    .map((p) => ({ p, horario: normalizarHorario(p.horario) ?? p.horario }))
    .sort((a, b) => a.horario.localeCompare(b.horario))
    .map(({ p, horario }) => {
      const servida = servidas.find((s) => s.plano_id === p.id && s.dia === dia) ?? null
      return { plano: { ...p, horario }, alimento: alimentos.find((a) => a.id === p.alimento_id) ?? null, servida, atrasada: !servida && agora != null && horario < agora }
    })
}

/** "2 de 3 refeições servidas", "Nenhuma refeição no plano". */
export function resumoDoDia(refeicoes: RefeicaoDoDia[]): string {
  if (refeicoes.length === 0) return 'Nenhuma refeição no plano'
  const servidas = refeicoes.filter((r) => r.servida).length
  if (servidas === refeicoes.length) return refeicoes.length === 1 ? 'Refeição do dia servida' : `As ${refeicoes.length} refeições do dia foram servidas`
  return `${servidas} de ${refeicoes.length} ${refeicoes.length === 1 ? 'refeição servida' : 'refeições servidas'}`
}

/** Petiscos registrados no dia. */
export function petiscosDoDia(servidas: RefeicaoServida[], dia: string): RefeicaoServida[] {
  return servidas.filter((s) => s.tipo === 'petisco' && s.dia === dia).sort((a, b) => a.servida_em.localeCompare(b.servida_em))
}

/** Total diário do plano por unidade: "160 g" ou "160 g + 1 sachê". Vazio sem plano. */
export function totalDoPlano(plano: RefeicaoPlano[]): string {
  const porUnidade = new Map<string, number>()
  for (const p of plano) if (p.ativo) porUnidade.set(p.unidade, (porUnidade.get(p.unidade) ?? 0) + p.quantidade)
  return [...porUnidade.entries()].map(([unidade, total]) => formatarQuantidade(total, unidade)).join(' + ')
}

/** Lista curta das restrições: "Frango (alergia), Leite (intolerância)". */
export function textoRestricoes(restricoes: Restricao[]): string {
  return restricoes.map((r) => `${r.alimento} (${rotuloMotivo(r.motivo).toLocaleLowerCase('pt-BR')})`).join(', ')
}

export const AVISO_ALIMENTACAO =
  'O PetLive guarda o plano e o que foi servido. Ele não calcula porção nem indica dieta: a quantidade é a orientada pelo veterinário ou pela embalagem. Mudanças na alimentação devem ser combinadas com o veterinário.'
