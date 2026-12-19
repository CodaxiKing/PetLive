import { supabase } from '../lib/supabase'
import type { Alergia, AlergiaParaSalvar, PerfilAlergias, RestricaoAlergia } from './alergias'

/** Alergias do pet e os alimentos marcados como alergia em Restrições. Lido do aparelho quando não há internet. */
export async function carregarPerfilAlergias(petId: string): Promise<PerfilAlergias> {
  const [alergias, restricoes] = await Promise.all([
    supabase.from('alergias_pet').select('id, pet_id, tipo, nome, gravidade, reacao, confirmada').eq('pet_id', petId).order('nome'),
    supabase.from('restricoes_alimentares').select('alimento, observacao').eq('pet_id', petId).eq('motivo', 'alergia').order('alimento'),
  ])
  const erro = alergias.error ?? restricoes.error
  if (erro) throw new Error(erro.message)
  return { alergias: (alergias.data ?? []) as Alergia[], restricoes: (restricoes.data ?? []) as RestricaoAlergia[] }
}

export async function salvarAlergia(petId: string, alergia: AlergiaParaSalvar, id: string | null): Promise<void> {
  const { error } = id
    ? await supabase.from('alergias_pet').update(alergia).eq('id', id)
    : await supabase.from('alergias_pet').insert({ pet_id: petId, ...alergia })
  if (!error) return
  if (error.code === '23505') throw new Error(`${alergia.nome} já está na lista.`)
  throw new Error(error.message)
}

export async function apagarAlergia(id: string): Promise<void> {
  const { error } = await supabase.from('alergias_pet').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
