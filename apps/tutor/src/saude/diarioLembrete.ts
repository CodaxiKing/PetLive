import type { Lembrete } from '../lembretes/types'
import { doPet } from '../pets/artigo'
import { supabase } from '../lib/supabase'
import { agendarUmLembrete, cancelarLembrete } from '../notificacoes/sincronizarLembretes'
import type { Pet } from '../pets/types'
import { ITEM_LEMBRETE_DIARIO, proximoLembreteDiario } from './diarioAlertas'
import { isoLocal } from './diarioRegras'

/**
 * Lembrete diário do diário de saúde: um lembrete comum (origem rotina),
 * um por pet, que repete todo dia. Usa o mesmo push e o Não perturbe dos
 * outros lembretes.
 */
const p2 = (n: number) => String(n).padStart(2, '0')
const agora = () => `${p2(new Date().getHours())}:${p2(new Date().getMinutes())}`

export type LembreteDiario = { lembrete: Lembrete; horario: string }

export async function carregarLembreteDiario(petId: string): Promise<LembreteDiario | null> {
  const { data, error } = await supabase.from('reminders').select('*').eq('pet_id', petId).eq('rotina_item', ITEM_LEMBRETE_DIARIO).maybeSingle()
  if (error) throw new Error(error.message)
  const lembrete = data as Lembrete | null
  if (!lembrete?.ativo) return null
  return { lembrete, horario: (lembrete.proxima_em.split('T')[1] ?? '').slice(0, 5) }
}

/** Liga (com o horário) ou desliga (horario null) o lembrete do diário do pet. */
export async function definirLembreteDiario(pet: Pet, horario: string | null, jaRegistrouHoje: boolean): Promise<void> {
  const { data, error } = await supabase
    .from('reminders')
    .upsert(
      {
        tutor_id: pet.tutor_id,
        pet_id: pet.id,
        origem: 'rotina',
        rotina_item: ITEM_LEMBRETE_DIARIO,
        tipo: 'outro',
        titulo: `Diário de saúde ${doPet(pet)}`,
        proxima_em: proximoLembreteDiario(isoLocal(new Date()), agora(), horario ?? '19:00', jaRegistrouHoje),
        repetir: 'diario',
        intervalo_dias: null,
        aviso_antes: true,
        ativo: horario != null,
      },
      { onConflict: 'pet_id,rotina_item' },
    )
    .select()
    .single()
  if (error) throw new Error(error.message)
  const lembrete = data as Lembrete
  // A notificação do aparelho é um reforço: se falhar, o lembrete continua valendo.
  await (lembrete.ativo ? agendarUmLembrete(lembrete) : cancelarLembrete(lembrete.id)).catch(() => undefined)
}

/**
 * O dia de hoje foi registrado: o lembrete de hoje não precisa mais avisar
 * e passa para amanhã. Nunca falha o registro do diário.
 */
export async function adiarLembreteDiario(petId: string): Promise<void> {
  try {
    const atual = await carregarLembreteDiario(petId)
    const hoje = isoLocal(new Date())
    if (!atual || (atual.lembrete.proxima_em.split('T')[0] ?? '') > hoje) return
    const proxima = proximoLembreteDiario(hoje, agora(), atual.horario, true)
    const { data } = await supabase.from('reminders').update({ proxima_em: proxima }).eq('id', atual.lembrete.id).select().single()
    if (data) await agendarUmLembrete(data as Lembrete).catch(() => undefined)
  } catch {
    // Sem rede ou sem permissão: o lembrete avisa uma vez a mais, e só.
  }
}
