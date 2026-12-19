import { supabase } from '../lib/supabase'
import type { Recorrente, RecorrenteForm } from './recorrentes'

const COLUNAS = 'id, pet_id, categoria, valor_centavos, descricao, intervalo_meses, dia, proxima_em'

export async function carregarRecorrentes(): Promise<Recorrente[]> {
  const { data, error } = await supabase.from('despesas_recorrentes').select(COLUNAS).order('proxima_em')
  if (error) throw new Error(error.message)
  return (data ?? []) as Recorrente[]
}

export async function carregarRecorrente(id: string): Promise<Recorrente | null> {
  const { data, error } = await supabase.from('despesas_recorrentes').select(COLUNAS).eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  return data as Recorrente | null
}

export async function salvarRecorrente(id: string | null, recorrente: RecorrenteForm): Promise<void> {
  const { error } = id
    ? await supabase.from('despesas_recorrentes').update(recorrente).eq('id', id)
    : await supabase.from('despesas_recorrentes').insert(recorrente)
  if (error) throw new Error(error.message)
}

export async function apagarRecorrente(id: string): Promise<void> {
  const { error } = await supabase.from('despesas_recorrentes').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/** Cria a despesa da vez e empurra o vencimento, numa transação só no banco. */
export async function lancarRecorrente(id: string, dataIso: string): Promise<string> {
  const { data, error } = await supabase.rpc('lancar_despesa_recorrente', { p_id: id, p_data: dataIso })
  if (error) throw new Error(error.message)
  return data as string
}
