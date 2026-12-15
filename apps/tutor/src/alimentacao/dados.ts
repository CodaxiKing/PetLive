import { supabase } from '../lib/supabase'
import { normalizarHorario, type Alimento, type AlimentoPronto, type RefeicaoPlano, type RefeicaoPronta, type RefeicaoServida, type Restricao } from './regras'

const COLUNAS_ALIMENTO = 'id, pet_id, nome, marca, tipo, composicao, embalagem_g, ativo'
const COLUNAS_PLANO = 'id, pet_id, alimento_id, horario, quantidade, unidade, observacao, ativo'
const COLUNAS_SERVIDA = 'id, pet_id, plano_id, alimento_id, alimento_nome, tipo, dia, servida_em, quantidade, unidade, comeu, observacao, criado_por'
const COLUNAS_RESTRICAO = 'id, pet_id, alimento, motivo, observacao'

// numeric chega como texto pelo PostgREST; time chega como 'HH:MM:SS'.
type LinhaPlano = Omit<RefeicaoPlano, 'quantidade'> & { quantidade: number | string }
type LinhaServida = Omit<RefeicaoServida, 'quantidade'> & { quantidade: number | string | null }
const lerPlano = (l: LinhaPlano): RefeicaoPlano => ({ ...l, quantidade: Number(l.quantidade), horario: normalizarHorario(l.horario) ?? l.horario })
const lerServida = (l: LinhaServida): RefeicaoServida => ({ ...l, quantidade: l.quantidade == null ? null : Number(l.quantidade) })

export type DadosAlimentacao = { alimentos: Alimento[]; plano: RefeicaoPlano[]; servidas: RefeicaoServida[]; restricoes: Restricao[] }

/** Tudo da alimentação do pet; das refeições servidas, só as do dia pedido. */
export async function carregarAlimentacao(petId: string, dia: string): Promise<DadosAlimentacao> {
  const [alimentos, plano, servidas, restricoes] = await Promise.all([
    supabase.from('alimentos_pet').select(COLUNAS_ALIMENTO).eq('pet_id', petId).eq('ativo', true).order('nome'),
    supabase.from('refeicoes_plano').select(COLUNAS_PLANO).eq('pet_id', petId).eq('ativo', true).order('horario'),
    supabase.from('refeicoes_servidas').select(COLUNAS_SERVIDA).eq('pet_id', petId).eq('dia', dia).order('servida_em'),
    supabase.from('restricoes_alimentares').select(COLUNAS_RESTRICAO).eq('pet_id', petId).order('alimento'),
  ])
  const erro = alimentos.error ?? plano.error ?? servidas.error ?? restricoes.error
  if (erro) throw new Error(erro.message)
  return {
    alimentos: (alimentos.data ?? []) as Alimento[],
    plano: ((plano.data ?? []) as LinhaPlano[]).map(lerPlano),
    servidas: ((servidas.data ?? []) as LinhaServida[]).map(lerServida),
    restricoes: (restricoes.data ?? []) as Restricao[],
  }
}

/** Só as restrições (página do pet e outras telas que avisam o que ele não pode comer). */
export async function carregarRestricoes(petId: string): Promise<Restricao[]> {
  const { data, error } = await supabase.from('restricoes_alimentares').select(COLUNAS_RESTRICAO).eq('pet_id', petId).order('alimento')
  if (error) throw new Error(error.message)
  return (data ?? []) as Restricao[]
}

export async function salvarAlimento(petId: string, alimento: AlimentoPronto, id?: string): Promise<void> {
  const { error } = id ? await supabase.from('alimentos_pet').update(alimento).eq('id', id) : await supabase.from('alimentos_pet').insert({ pet_id: petId, ...alimento })
  if (error) throw new Error(error.message)
}

/** Apaga o alimento e as refeições do plano que o usam; o histórico do que foi servido fica. */
export async function apagarAlimento(id: string): Promise<void> {
  const { error } = await supabase.from('alimentos_pet').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function salvarRefeicao(petId: string, refeicao: RefeicaoPronta, id?: string): Promise<void> {
  const { error } = id ? await supabase.from('refeicoes_plano').update(refeicao).eq('id', id) : await supabase.from('refeicoes_plano').insert({ pet_id: petId, ...refeicao })
  if (error) {
    if (error.code === '23505') throw new Error(`Já existe uma refeição às ${refeicao.horario}.`)
    throw new Error(error.message)
  }
}

export async function apagarRefeicao(id: string): Promise<void> {
  const { error } = await supabase.from('refeicoes_plano').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/** Marca a refeição do plano como servida no dia. Devolve false se outra pessoa já tinha servido. */
export async function servirRefeicao(refeicao: RefeicaoPlano, alimentoNome: string, dia: string): Promise<boolean> {
  const { error } = await supabase.from('refeicoes_servidas').insert({
    pet_id: refeicao.pet_id,
    plano_id: refeicao.id,
    alimento_id: refeicao.alimento_id,
    alimento_nome: alimentoNome,
    tipo: 'refeicao',
    dia,
    quantidade: refeicao.quantidade,
    unidade: refeicao.unidade,
  })
  if (!error) return true
  // 23505: quem divide a guarda marcou esta refeição neste meio-tempo.
  if (error.code === '23505') return false
  throw new Error(error.message)
}

export async function registrarPetisco(petId: string, nome: string, quantidade: number | null, dia: string): Promise<void> {
  const { error } = await supabase.from('refeicoes_servidas').insert({ pet_id: petId, alimento_nome: nome, tipo: 'petisco', dia, quantidade, unidade: quantidade == null ? null : 'unidade' })
  if (error) throw new Error(error.message)
}

export async function definirComeu(servidaId: string, comeu: string | null): Promise<void> {
  const { error } = await supabase.from('refeicoes_servidas').update({ comeu }).eq('id', servidaId)
  if (error) throw new Error(error.message)
}

/** Desfaz um registro de servido (marcado por engano). */
export async function apagarServida(id: string): Promise<void> {
  const { error } = await supabase.from('refeicoes_servidas').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function criarRestricao(petId: string, restricao: { alimento: string; motivo: string; observacao: string | null }): Promise<void> {
  const { error } = await supabase.from('restricoes_alimentares').insert({ pet_id: petId, ...restricao })
  if (error) {
    if (error.code === '23505') throw new Error(`${restricao.alimento} já está nas restrições.`)
    throw new Error(error.message)
  }
}

export async function apagarRestricao(id: string): Promise<void> {
  const { error } = await supabase.from('restricoes_alimentares').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
