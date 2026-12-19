import type { Lembrete } from '../lembretes/types'
import { supabase } from '../lib/supabase'
import { lembreteDaValidade, type ItemValidade, type TipoItemValidade } from './validade'

const TABELA: Record<TipoItemValidade, 'medications' | 'alimentos_pet'> = { remedio: 'medications', suplemento: 'medications', alimento: 'alimentos_pet' }

type Linha = { id: string; nome: string; tipo?: string | null; validade: string | null; validade_lembrete: string | null }

/** Remédios, suplementos e alimentos em uso do pet, com a validade de cada um. */
export async function carregarValidades(petId: string): Promise<ItemValidade[]> {
  const [remedios, alimentos] = await Promise.all([
    supabase.from('medications').select('id, nome, tipo, validade, validade_lembrete').eq('pet_id', petId).eq('ativo', true),
    supabase.from('alimentos_pet').select('id, nome, validade, validade_lembrete').eq('pet_id', petId).eq('ativo', true),
  ])
  if (remedios.error) throw new Error(remedios.error.message)
  if (alimentos.error) throw new Error(alimentos.error.message)
  const item = (l: Linha, tipo: TipoItemValidade): ItemValidade => ({ id: l.id, tipo, nome: l.nome, validade: l.validade, lembreteId: l.validade_lembrete })
  return [
    ...((remedios.data ?? []) as Linha[]).map((l) => item(l, l.tipo === 'suplemento' ? 'suplemento' : 'remedio')),
    ...((alimentos.data ?? []) as Linha[]).map((l) => item(l, 'alimento')),
  ]
}

export type ResultadoValidade = {
  /** Lembrete novo, para agendar a notificação no aparelho. */
  lembrete: Lembrete | null
  /** Lembrete antigo apagado, para cancelar a notificação. */
  lembreteApagado: string | null
  /** A validade foi salva, mas o lembrete não pôde ser criado. */
  lembreteFalhou: boolean
}

/**
 * Grava (ou tira) a validade e troca o lembrete que avisa antes de vencer.
 * A validade é o que importa: falha no lembrete não desfaz a gravação.
 */
export async function definirValidade(
  item: ItemValidade,
  validade: string | null,
  contexto: { petId: string; petNome: string; tutorId: string; hoje: string },
): Promise<ResultadoValidade> {
  const tabela = TABELA[item.tipo]
  const { error } = await supabase.from(tabela).update({ validade, validade_lembrete: null }).eq('id', item.id)
  if (error) throw new Error(error.message)

  let lembreteApagado: string | null = null
  if (item.lembreteId) {
    const apagado = await supabase.from('reminders').delete().eq('id', item.lembreteId)
    if (!apagado.error) lembreteApagado = item.lembreteId
  }

  const novo = lembreteDaValidade(item.nome, contexto.petNome, validade, contexto.hoje)
  if (!novo) return { lembrete: null, lembreteApagado, lembreteFalhou: false }

  const criado = await supabase
    .from('reminders')
    .insert({ tutor_id: contexto.tutorId, pet_id: contexto.petId, tipo: 'outro', titulo: novo.titulo, proxima_em: novo.proxima_em, repetir: 'nao', aviso_antes: true })
    .select()
    .single()
  if (criado.error || !criado.data) return { lembrete: null, lembreteApagado, lembreteFalhou: true }
  const lembrete = criado.data as Lembrete
  await supabase.from(tabela).update({ validade_lembrete: lembrete.id }).eq('id', item.id)
  return { lembrete, lembreteApagado, lembreteFalhou: false }
}
