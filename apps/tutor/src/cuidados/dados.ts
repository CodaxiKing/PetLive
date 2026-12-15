import { supabase } from '../lib/supabase'
import type { CuidadoFeito } from './regras'

const COLUNAS = 'id, pet_id, reminder_id, rotina_item, titulo, previsto_para, feito_em, feito_por'

/** Cuidados concluídos do pet desde `desde`, do mais recente ao mais antigo. */
export async function carregarFeitos(petId: string, desde: Date, limite = 300): Promise<CuidadoFeito[]> {
  const { data, error } = await supabase
    .from('cuidados_feitos')
    .select(COLUNAS)
    .eq('pet_id', petId)
    .gte('feito_em', desde.toISOString())
    .order('feito_em', { ascending: false })
    .limit(limite)
  if (error) throw new Error(error.message)
  return (data ?? []) as CuidadoFeito[]
}

/** Tira do histórico um "feito" marcado por engano. O lembrete não volta para a data anterior. */
export async function apagarFeito(id: string): Promise<void> {
  const { error } = await supabase.from('cuidados_feitos').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
