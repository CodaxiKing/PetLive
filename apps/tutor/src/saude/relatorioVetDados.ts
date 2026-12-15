import { supabase } from '../lib/supabase'
import type { Pet } from '../pets/types'
import { textoAlergias } from './alergias'
import { carregarPerfilAlergias } from './alergiasDados'
import { carregarCatalogo, carregarCondicoes, carregarRegistrosDoPet, urlsFotosCondicao } from './condicoes'
import { carregarConsultas } from './consultas'
import { carregarDiario } from './diario'
import { isoLocal } from './diarioRegras'
import { carregarPesos } from './peso'
import { inicioDoPeriodo, type CondicaoRelatorio, type DadosRelatorio, type TratamentoRelatorio } from './relatorioVet'

/** No máximo esta quantidade de fotos tem o endereço gerado para o PDF. */
const LIMITE_FOTOS = 48

type LinhaTratamento = {
  id: string
  nome: string
  dose: string | null
  frequencia: string | null
  tipo?: string | null
  inicio: string
  fim: string | null
  ativo: boolean
  condicao_id?: string | null
}

/**
 * Tudo o que entra no relatório do pet no período. Qualquer leitura que
 * falhe derruba o relatório inteiro: é melhor não gerar do que entregar ao
 * veterinário um documento com uma parte faltando sem aviso.
 */
export async function carregarRelatorio(pet: Pet, usuarioId: string, dias: number): Promise<DadosRelatorio> {
  const hoje = isoLocal(new Date())
  const desde = inicioDoPeriodo(hoje, dias)
  const desdeInstante = new Date(`${desde}T00:00:00`)

  const [catalogo, condicoes, registros, diario, pesos, consultas, resTratamentos, resVacinas, resPerfil, perfilAlergias] = await Promise.all([
    carregarCatalogo(),
    carregarCondicoes(pet.id),
    carregarRegistrosDoPet(pet.id, desdeInstante),
    carregarDiario(pet.id, desde),
    carregarPesos(pet.id),
    carregarConsultas(pet.id),
    // '*' para funcionar também em banco que ainda não tem `tipo` e `condicao_id`.
    supabase.from('medications').select('*').eq('pet_id', pet.id).order('nome'),
    supabase.from('vaccinations').select('nome, aplicada_em, proxima_dose').eq('pet_id', pet.id).order('aplicada_em', { ascending: false }),
    supabase.from('profiles').select('nome').eq('id', usuarioId).maybeSingle(),
    carregarPerfilAlergias(pet.id),
  ])
  if (resTratamentos.error) throw new Error(resTratamentos.error.message)
  if (resVacinas.error) throw new Error(resVacinas.error.message)

  const linhas = (resTratamentos.data ?? []) as LinhaTratamento[]
  const dadas = new Map<string, number>()
  if (linhas.length > 0) {
    const { data, error } = await supabase
      .from('medication_doses')
      .select('medication_id')
      .in('medication_id', linhas.map((l) => l.id))
      .gte('confirmada_em', desdeInstante.toISOString())
      .limit(5000)
    if (error) throw new Error(error.message)
    for (const dose of (data ?? []) as { medication_id: string }[]) dadas.set(dose.medication_id, (dadas.get(dose.medication_id) ?? 0) + 1)
  }
  const tratamentos: TratamentoRelatorio[] = linhas.map((l) => ({
    id: l.id,
    nome: l.nome,
    dose: l.dose,
    frequencia: l.frequencia,
    tipo: l.tipo === 'suplemento' ? 'suplemento' : 'remedio',
    inicio: l.inicio,
    fim: l.fim,
    ativo: l.ativo,
    condicao_id: l.condicao_id ?? null,
    dosesDadas: dadas.get(l.id) ?? 0,
  }))

  const doRelatorio: CondicaoRelatorio[] = condicoes.flatMap((condicao) => {
    const definicao = catalogo.find((c) => c.tipo === condicao.tipo)
    return definicao ? [{ condicao, definicao, registros: registros.filter((r) => r.condicao_id === condicao.id) }] : []
  })

  const caminhos = registros.flatMap((r) => (r.foto_path ? [r.foto_path] : [])).slice(0, LIMITE_FOTOS)
  // Sem as fotos o relatório ainda vale: os registros continuam listados.
  const fotos = await urlsFotosCondicao(caminhos).catch(() => ({}))

  return {
    pet: {
      nome: pet.nome,
      especie: pet.especie ?? null,
      raca: pet.raca ?? null,
      sexo: pet.sexo ?? null,
      nascimento: pet.nascimento ?? null,
      castrado: pet.castrado ?? null,
      peso_atual: pet.peso_atual ?? null,
      alergias: textoAlergias(perfilAlergias, pet.alergias),
    },
    tutor: (resPerfil.data as { nome: string | null } | null)?.nome ?? null,
    hoje,
    dias,
    condicoes: doRelatorio,
    diario,
    tratamentos,
    pesos,
    vacinas: (resVacinas.data ?? []) as DadosRelatorio['vacinas'],
    consultas,
    fotos,
  }
}
