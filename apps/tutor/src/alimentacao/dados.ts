import { supabase } from '../lib/supabase'
import type { Lembrete } from '../lembretes/types'
import type { Adaptacao, Transicao } from './estoque'
import { normalizarHorario, type Alimento, type AlimentoPronto, type RefeicaoPlano, type RefeicaoPronta, type RefeicaoServida, type Restricao } from './regras'

const COLUNAS_ALIMENTO = 'id, pet_id, nome, marca, tipo, composicao, embalagem_g, estoque_g, kcal_por_100g, kcal_por_unidade, ativo'
const COLUNAS_TRANSICAO = 'id, pet_id, de_alimento_id, para_alimento_id, de_nome, para_nome, inicio, dias, status, encerrada_em, adaptacao, observacao, reminder_ids'
const COLUNAS_PLANO = 'id, pet_id, alimento_id, horario, quantidade, unidade, observacao, ativo'
const COLUNAS_SERVIDA = 'id, pet_id, plano_id, alimento_id, alimento_nome, tipo, dia, servida_em, quantidade, unidade, comeu, observacao, criado_por'
const COLUNAS_RESTRICAO = 'id, pet_id, alimento, motivo, observacao'

// numeric chega como texto pelo PostgREST; time chega como 'HH:MM:SS'.
type LinhaPlano = Omit<RefeicaoPlano, 'quantidade'> & { quantidade: number | string }
type LinhaServida = Omit<RefeicaoServida, 'quantidade'> & { quantidade: number | string | null }
const lerPlano = (l: LinhaPlano): RefeicaoPlano => ({ ...l, quantidade: Number(l.quantidade), horario: normalizarHorario(l.horario) ?? l.horario })
const lerServida = (l: LinhaServida): RefeicaoServida => ({ ...l, quantidade: l.quantidade == null ? null : Number(l.quantidade) })

export type DadosAlimentacao = { alimentos: Alimento[]; plano: RefeicaoPlano[]; servidas: RefeicaoServida[]; restricoes: Restricao[]; /** Troca de ração em andamento, se houver. */ transicao: Transicao | null }

/** Tudo da alimentação do pet; das refeições servidas, só as do dia pedido. */
export async function carregarAlimentacao(petId: string, dia: string): Promise<DadosAlimentacao> {
  const [alimentos, plano, servidas, restricoes, transicao] = await Promise.all([
    supabase.from('alimentos_pet').select(COLUNAS_ALIMENTO).eq('pet_id', petId).eq('ativo', true).order('nome'),
    supabase.from('refeicoes_plano').select(COLUNAS_PLANO).eq('pet_id', petId).eq('ativo', true).order('horario'),
    supabase.from('refeicoes_servidas').select(COLUNAS_SERVIDA).eq('pet_id', petId).eq('dia', dia).order('servida_em'),
    supabase.from('restricoes_alimentares').select(COLUNAS_RESTRICAO).eq('pet_id', petId).order('alimento'),
    supabase.from('transicoes_alimentares').select(COLUNAS_TRANSICAO).eq('pet_id', petId).eq('status', 'em_andamento').maybeSingle(),
  ])
  const erro = alimentos.error ?? plano.error ?? servidas.error ?? restricoes.error ?? transicao.error
  if (erro) throw new Error(erro.message)
  return {
    // numeric chega como texto pelo PostgREST.
    alimentos: ((alimentos.data ?? []) as Alimento[]).map((a) => ({
      ...a,
      kcal_por_100g: a.kcal_por_100g == null ? null : Number(a.kcal_por_100g),
      kcal_por_unidade: a.kcal_por_unidade == null ? null : Number(a.kcal_por_unidade),
    })),
    plano: ((plano.data ?? []) as LinhaPlano[]).map(lerPlano),
    servidas: ((servidas.data ?? []) as LinhaServida[]).map(lerServida),
    restricoes: (restricoes.data ?? []) as Restricao[],
    transicao: (transicao.data ?? null) as Transicao | null,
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

/** Ajusta quanto tem em casa (gramas). Usado em "Abri uma embalagem nova". */
export async function definirEstoque(alimentoId: string, estoqueG: number | null): Promise<void> {
  const { error } = await supabase.from('alimentos_pet').update({ estoque_g: estoqueG }).eq('id', alimentoId)
  if (error) throw new Error(error.message)
}

/** Todas as trocas de ração do pet, da mais recente à mais antiga. */
export async function carregarTransicoes(petId: string): Promise<Transicao[]> {
  const { data, error } = await supabase.from('transicoes_alimentares').select(COLUNAS_TRANSICAO).eq('pet_id', petId).order('inicio', { ascending: false }).limit(50)
  if (error) throw new Error(error.message)
  return (data ?? []) as Transicao[]
}

/**
 * Começa uma troca de ração e, se pedido, cria um lembrete por fase.
 * Os lembretes são opcionais: se falharem, a troca fica e o retorno avisa.
 */
export async function criarTransicao(
  nova: { pet_id: string; de: Alimento; para: Alimento; inicio: string; dias: number },
  lembretes: { tutorId: string; itens: { titulo: string; proxima_em: string }[] } | null,
): Promise<{ transicao: Transicao; lembretesCriados: Lembrete[]; lembretesFalharam: boolean }> {
  const { data, error } = await supabase
    .from('transicoes_alimentares')
    .insert({ pet_id: nova.pet_id, de_alimento_id: nova.de.id, para_alimento_id: nova.para.id, de_nome: nova.de.nome, para_nome: nova.para.nome, inicio: nova.inicio, dias: nova.dias })
    .select(COLUNAS_TRANSICAO)
    .single()
  if (error) {
    if (error.code === '23505') throw new Error('Já existe uma troca de ração em andamento.')
    throw new Error(error.message)
  }
  const transicao = data as Transicao
  if (!lembretes || lembretes.itens.length === 0) return { transicao, lembretesCriados: [], lembretesFalharam: false }

  const criados = await supabase
    .from('reminders')
    .insert(lembretes.itens.map((l) => ({ tutor_id: lembretes.tutorId, pet_id: nova.pet_id, tipo: 'outro', titulo: l.titulo, proxima_em: l.proxima_em, repetir: 'nao', aviso_antes: true })))
    .select()
  if (criados.error) return { transicao, lembretesCriados: [], lembretesFalharam: true }
  const lista = (criados.data ?? []) as Lembrete[]
  const ids = lista.map((l) => l.id)
  const ligados = await supabase.from('transicoes_alimentares').update({ reminder_ids: ids }).eq('id', transicao.id)
  return { transicao: { ...transicao, reminder_ids: ligados.error ? [] : ids }, lembretesCriados: lista, lembretesFalharam: false }
}

/** Encerra a troca (concluída ou interrompida), anota a adaptação e apaga os lembretes que sobraram. */
export async function encerrarTransicao(t: Transicao, status: 'concluida' | 'interrompida', adaptacao: Adaptacao | null, observacao: string | null): Promise<void> {
  const { error } = await supabase.from('transicoes_alimentares').update({ status, adaptacao, observacao, reminder_ids: [] }).eq('id', t.id)
  if (error) throw new Error(error.message)
  // Lembretes que ficarem para trás só avisam à toa; não impedem o encerramento.
  if (t.reminder_ids.length > 0) await supabase.from('reminders').delete().in('id', t.reminder_ids)
}

/** Passa as refeições do plano de um alimento para outro (fim da troca). */
export async function trocarAlimentoDoPlano(petId: string, deId: string, paraId: string): Promise<void> {
  const { error } = await supabase.from('refeicoes_plano').update({ alimento_id: paraId }).eq('pet_id', petId).eq('alimento_id', deId)
  if (error) throw new Error(error.message)
}
