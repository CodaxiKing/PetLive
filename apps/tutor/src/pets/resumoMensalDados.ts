import { todasAsPaginas } from '../lib/paginas'
import { supabase } from '../lib/supabase'
import { repositorioPasseiosLocal } from '../passeios/local'
import { resumirMes, somarMes, type LinhasMes, type ResumoMes } from './resumoMensal'

function conferir<T>(r: { data: unknown; error: { message: string } | null }): T[] {
  if (r.error) throw new Error(r.error.message)
  return (r.data ?? []) as T[]
}

/**
 * Lê o mês pedido e o anterior. Os passeios vêm do aparelho, como no histórico;
 * se a leitura deles falhar, o resto do resumo continua valendo.
 */
export async function carregarResumoMes(petId: string, tutorId: string | null, mes: string, agora: number = Date.now()): Promise<{ resumo: ResumoMes; semPasseios: boolean }> {
  const de = `${somarMes(mes, -1)}-01`
  const ate = `${somarMes(mes, 1)}-01`
  const inicio = new Date(`${de}T00:00:00`).toISOString()
  const fim = new Date(`${ate}T00:00:00`).toISOString()
  let semPasseios = false

  const doses = async (): Promise<LinhasMes['doses']> => {
    const remedios = conferir<{ id: string }>(await supabase.from('medications').select('id').eq('pet_id', petId))
    if (remedios.length === 0) return []
    return todasAsPaginas<{ confirmada_em: string | null }>((a, b) =>
      supabase.from('medication_doses').select('confirmada_em').in('medication_id', remedios.map((r) => r.id)).gte('confirmada_em', inicio).lt('confirmada_em', fim).order('id').range(a, b),
    )
  }

  const [pesos, vacinas, vermifugos, consultas, dosesDadas, diario, despesas, passeios] = await Promise.all([
    supabase.from('weights').select('peso, medido_em').eq('pet_id', petId).lt('medido_em', ate).order('medido_em', { ascending: false }).limit(200).then((r) => conferir<LinhasMes['pesos'][number]>(r)),
    supabase.from('vaccinations').select('nome, aplicada_em, proxima_dose').eq('pet_id', petId).then((r) => conferir<LinhasMes['vacinas'][number]>(r)),
    supabase.from('dewormings').select('produto, aplicado_em, proxima_dose').eq('pet_id', petId).then((r) => conferir<LinhasMes['vermifugos'][number]>(r)),
    supabase.from('visits').select('motivo, realizada_em').eq('pet_id', petId).gte('realizada_em', de).then((r) => conferir<LinhasMes['consultas'][number]>(r)),
    doses(),
    supabase.from('diario_saude').select('data').eq('pet_id', petId).gte('data', de).lt('data', ate).then((r) => conferir<LinhasMes['diario'][number]>(r)),
    supabase.from('despesas').select('valor_centavos, categoria, data').eq('pet_id', petId).gte('data', de).lt('data', ate).then((r) => conferir<LinhasMes['despesas'][number]>(r)),
    tutorId ? repositorioPasseiosLocal(tutorId).carregar().catch(() => { semPasseios = true; return [] }) : Promise.resolve([]),
  ])
  return { resumo: resumirMes({ pesos, vacinas, vermifugos, consultas, doses: dosesDadas, diario, despesas, passeios }, mes, { petId, tutorId, agora }), semPasseios }
}
