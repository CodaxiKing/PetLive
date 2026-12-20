import { supabase } from '../lib/supabase'
import type { Dieta, DietaPronta } from './meta'

const COLUNAS = 'id, pet_id, abordagem, kcal_dia, dieta_terapeutica, profissional, tipo_profissional, orientacoes, inicio, revisar_em, ativo, encerrada_em'

/** Dieta em vigor e as encerradas, da mais recente para a mais antiga. */
export async function carregarDietas(petId: string): Promise<{ atual: Dieta | null; anteriores: Dieta[] }> {
  const { data, error } = await supabase.from('dietas_pet').select(COLUNAS).eq('pet_id', petId).order('inicio', { ascending: false }).limit(30)
  if (error) throw new Error(error.message)
  const lista = (data ?? []) as Dieta[]
  return { atual: lista.find((d) => d.ativo) ?? null, anteriores: lista.filter((d) => !d.ativo) }
}

/** Só a dieta em vigor (cartão da Alimentação). */
export async function dietaAtual(petId: string): Promise<Dieta | null> {
  const { data, error } = await supabase.from('dietas_pet').select(COLUNAS).eq('pet_id', petId).eq('ativo', true).maybeSingle()
  if (error) throw new Error(error.message)
  return (data ?? null) as Dieta | null
}

export async function salvarDieta(petId: string, dieta: DietaPronta, id?: string): Promise<void> {
  const { error } = id ? await supabase.from('dietas_pet').update(dieta).eq('id', id) : await supabase.from('dietas_pet').insert({ pet_id: petId, ...dieta })
  if (error) {
    if (error.code === '23505') throw new Error('Já existe uma dieta em vigor. Encerre a atual antes de cadastrar outra.')
    throw new Error(error.message)
  }
}

/** Encerra a dieta: ela sai do cartão e fica no histórico. */
export async function encerrarDieta(id: string): Promise<void> {
  const { error } = await supabase.from('dietas_pet').update({ ativo: false }).eq('id', id)
  if (error) throw new Error(error.message)
}
