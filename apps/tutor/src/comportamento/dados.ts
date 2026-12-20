import { supabase } from '../lib/supabase'
import type { Resultado, TipoRegistro } from './regras'

export type RegistroComportamento = {
  id: string
  pet_id: string
  dia: string
  tipo: TipoRegistro
  assunto: string
  resultado: Resultado | null
  intensidade: number | null
  gatilho: string | null
  observacao: string | null
}

const COLUNAS = 'id, pet_id, dia, tipo, assunto, resultado, intensidade, gatilho, observacao'

export async function carregarComportamento(petId: string, desde: string): Promise<RegistroComportamento[]> {
  const { data, error } = await supabase.from('diario_comportamento').select(COLUNAS).eq('pet_id', petId).gte('dia', desde).order('dia', { ascending: false }).order('criado_em', { ascending: false }).limit(300)
  if (error) throw new Error(error.message)
  return (data ?? []) as RegistroComportamento[]
}

export async function registrarComportamento(petId: string, r: Omit<RegistroComportamento, 'id' | 'pet_id'>): Promise<void> {
  const { error } = await supabase.from('diario_comportamento').insert({ pet_id: petId, ...r })
  if (error) throw new Error(error.message)
}

export async function apagarComportamento(id: string): Promise<void> {
  const { error } = await supabase.from('diario_comportamento').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
