import { supabase } from '../lib/supabase'
import { normalizarDiario, validarDiario, type DadosDiario, type RegistroDiario } from './diarioRegras'
import { lerBytesArquivo } from '../lib/bytesArquivo'

const COLUNAS =
  'id, pet_id, data, humor, apetite, energia, agua, sono, sono_horas, fezes, fezes_vezes, urina, coceira, mobilidade, sintomas, observacao, foto_path, temperatura, umidade, desencadeadores, criado_por, atualizado_por'

type Linha = Omit<RegistroDiario, 'sono_horas' | 'sintomas' | 'temperatura' | 'desencadeadores'> & {
  sono_horas: number | string | null
  sintomas: string[] | null
  temperatura?: number | string | null
  desencadeadores?: string[] | null
}

function lerLinha(l: Linha): RegistroDiario {
  // numeric chega como texto pelo PostgREST.
  return {
    ...l,
    sono_horas: l.sono_horas == null ? null : Number(l.sono_horas),
    sintomas: l.sintomas ?? [],
    temperatura: l.temperatura == null ? null : Number(l.temperatura),
    umidade: l.umidade ?? null,
    desencadeadores: l.desencadeadores ?? [],
  }
}

/** Registros do pet a partir de `desde` ('YYYY-MM-DD'), do mais novo para o mais antigo. */
export async function carregarDiario(petId: string, desde: string): Promise<RegistroDiario[]> {
  const { data, error } = await supabase
    .from('diario_saude')
    .select(COLUNAS)
    .eq('pet_id', petId)
    .gte('data', desde)
    .order('data', { ascending: false })
  if (error) throw new Error(error.message)
  return ((data ?? []) as Linha[]).map(lerLinha)
}

/** O registro de um dia, ou null quando ainda não existe. */
export async function carregarDia(petId: string, data: string): Promise<RegistroDiario | null> {
  const { data: linha, error } = await supabase
    .from('diario_saude')
    .select(COLUNAS)
    .eq('pet_id', petId)
    .eq('data', data)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return linha ? lerLinha(linha as Linha) : null
}

/** Quais destes pets já têm registro no dia (estado "registrado hoje" do Início). */
export async function petsComRegistro(petIds: string[], data: string): Promise<Set<string>> {
  if (petIds.length === 0) return new Set()
  const { data: linhas, error } = await supabase.from('diario_saude').select('pet_id').in('pet_id', petIds).eq('data', data)
  if (error) throw new Error(error.message)
  return new Set(((linhas ?? []) as { pet_id: string }[]).map((l) => l.pet_id))
}

/**
 * Grava o dia: atualiza o registro existente ou cria um. Não usa upsert
 * porque outra pessoa da guarda pode ter criado o registro (e a foto dela
 * fica na pasta dela, o que a regra de inserção recusaria).
 */
export async function salvarDia(petId: string, data: string, dados: DadosDiario): Promise<void> {
  const limpo = normalizarDiario(dados)
  const problema = validarDiario(limpo)
  if (problema) throw new Error(problema)

  const atualizar = async (id: string) => {
    const { error } = await supabase.from('diario_saude').update(limpo).eq('id', id)
    if (error) throw new Error(error.message)
  }

  const existente = await carregarDia(petId, data)
  if (existente) return atualizar(existente.id)

  const { error } = await supabase.from('diario_saude').insert({ pet_id: petId, data, ...limpo })
  if (!error) return
  // 23505: alguém da guarda registrou o mesmo dia neste meio-tempo.
  if (error.code === '23505') {
    const criado = await carregarDia(petId, data)
    if (criado) return atualizar(criado.id)
  }
  throw new Error(error.message)
}

export async function apagarDia(registro: Pick<RegistroDiario, 'id' | 'foto_path'>): Promise<void> {
  const { error } = await supabase.from('diario_saude').delete().eq('id', registro.id)
  if (error) throw new Error(error.message)
  if (registro.foto_path) await removerFotoDiario(registro.foto_path)
}

/** Foto do sintoma na pasta de quem envia, no bucket privado. */
export async function enviarFotoDiario(usuarioId: string, petId: string, uri: string, mimeType?: string): Promise<string> {
  const extensao = mimeType?.includes('png') ? 'png' : mimeType?.includes('webp') ? 'webp' : 'jpg'
  const caminho = `${usuarioId}/diario/${petId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensao}`
  const bytes = await lerBytesArquivo(uri)
  if (bytes.byteLength > 10 * 1024 * 1024) throw new Error('A foto deve ter no máximo 10 MB.')
  const { error } = await supabase.storage
    .from('anexos')
    .upload(caminho, bytes, { contentType: mimeType ?? `image/${extensao === 'jpg' ? 'jpeg' : extensao}` })
  if (error) throw new Error('Não deu para enviar a foto. Tente de novo.')
  return caminho
}

/** Só apaga de verdade o que está na pasta de quem chama; o resto o storage recusa. */
export async function removerFotoDiario(caminho: string): Promise<void> {
  await supabase.storage.from('anexos').remove([caminho]).catch(() => undefined)
}

export async function urlFotoDiario(caminho: string): Promise<string | null> {
  const { data } = await supabase.storage.from('anexos').createSignedUrl(caminho, 3600)
  return data?.signedUrl ?? null
}
