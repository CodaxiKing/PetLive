import { supabase } from '../lib/supabase'
import type { Intensidade, Meta, TipoAtividade } from './regras'

export type Escore = { id: string; pet_id: string; dia: string; escore: number; avaliado_por: 'tutor' | 'veterinario'; observacao: string | null }
export type Atividade = { id: string; pet_id: string; dia: string; tipo: TipoAtividade; minutos: number; intensidade: Intensidade; observacao: string | null }

export async function carregarEscores(petId: string): Promise<Escore[]> {
  const { data, error } = await supabase.from('escore_corporal').select('id, pet_id, dia, escore, avaliado_por, observacao').eq('pet_id', petId).order('dia', { ascending: false }).order('criado_em', { ascending: false }).limit(50)
  if (error) throw new Error(error.message)
  return (data ?? []) as Escore[]
}

export async function registrarEscore(petId: string, e: { dia: string; escore: number; avaliado_por: 'tutor' | 'veterinario'; observacao: string | null }): Promise<void> {
  const { error } = await supabase.from('escore_corporal').insert({ pet_id: petId, ...e })
  if (error) throw new Error(error.message)
}

export async function apagarEscore(id: string): Promise<void> {
  const { error } = await supabase.from('escore_corporal').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/** Atividades desde `desde` ('AAAA-MM-DD') e a meta do pet. */
export async function carregarAtividades(petId: string, desde: string): Promise<{ atividades: Atividade[]; meta: Meta | null }> {
  const [a, m] = await Promise.all([
    supabase.from('atividades_pet').select('id, pet_id, dia, tipo, minutos, intensidade, observacao').eq('pet_id', petId).gte('dia', desde).order('dia', { ascending: false }).order('criado_em', { ascending: false }),
    supabase.from('metas_atividade').select('minutos_dia, intensidade_max, limitacoes, definida_por').eq('pet_id', petId).maybeSingle(),
  ])
  const erro = a.error ?? m.error
  if (erro) throw new Error(erro.message)
  return { atividades: (a.data ?? []) as Atividade[], meta: (m.data ?? null) as Meta | null }
}

export async function registrarAtividade(petId: string, a: { dia: string; tipo: TipoAtividade; minutos: number; intensidade: Intensidade; observacao: string | null }): Promise<void> {
  const { error } = await supabase.from('atividades_pet').insert({ pet_id: petId, ...a })
  if (error) throw new Error(error.message)
}

export async function apagarAtividade(id: string): Promise<void> {
  const { error } = await supabase.from('atividades_pet').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function salvarMeta(petId: string, meta: Meta): Promise<void> {
  const { error } = await supabase.from('metas_atividade').upsert({ pet_id: petId, ...meta }, { onConflict: 'pet_id' })
  if (error) throw new Error(error.message)
}

export async function apagarMeta(petId: string): Promise<void> {
  const { error } = await supabase.from('metas_atividade').delete().eq('pet_id', petId)
  if (error) throw new Error(error.message)
}
