import { supabase } from '../lib/supabase'
import type { TipoJornada } from './jornadas'

export type JornadaPet = {
  id: string
  pet_id: string
  tipo: TipoJornada
  inicio: string
  status: 'ativa' | 'concluida' | 'encerrada'
  feitos: string[]
  encerrada_em: string | null
}

const COLUNAS = 'id, pet_id, tipo, inicio, status, feitos, encerrada_em'

/** Jornadas do pet, as ativas primeiro. */
export async function carregarJornadas(petId: string): Promise<JornadaPet[]> {
  const { data, error } = await supabase.from('jornadas_pet').select(COLUNAS).eq('pet_id', petId).order('criado_em', { ascending: false }).limit(30)
  if (error) throw new Error(error.message)
  const lista = (data ?? []) as JornadaPet[]
  return [...lista.filter((j) => j.status === 'ativa'), ...lista.filter((j) => j.status !== 'ativa')]
}

export async function comecarJornada(petId: string, tipo: TipoJornada, inicio: string): Promise<JornadaPet> {
  const { data, error } = await supabase.from('jornadas_pet').insert({ pet_id: petId, tipo, inicio }).select(COLUNAS).single()
  if (error) {
    if (error.code === '23505') throw new Error('Esta jornada já está em andamento.')
    throw new Error(error.message)
  }
  return data as JornadaPet
}

/** Marca ou desmarca uma etapa. Lê antes para não apagar o que outra pessoa da guarda marcou. */
export async function marcarEtapa(id: string, etapa: string, feita: boolean): Promise<string[]> {
  const atual = await supabase.from('jornadas_pet').select('feitos').eq('id', id).single()
  if (atual.error) throw new Error(atual.error.message)
  const feitos = new Set((atual.data as { feitos: string[] }).feitos)
  if (feita) feitos.add(etapa)
  else feitos.delete(etapa)
  const { data, error } = await supabase.from('jornadas_pet').update({ feitos: [...feitos] }).eq('id', id).select('feitos').single()
  if (error) throw new Error(error.message)
  return (data as { feitos: string[] }).feitos
}

export async function encerrarJornada(id: string, status: 'concluida' | 'encerrada'): Promise<void> {
  const { error } = await supabase.from('jornadas_pet').update({ status }).eq('id', id)
  if (error) throw new Error(error.message)
}
