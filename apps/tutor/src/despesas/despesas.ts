import { supabase } from '../lib/supabase'

/** Despesas do pet (BUSINESS.md 5.32): só registro, privado do tutor. */
import type { Categoria } from './categorias'
import { lerBytesArquivo } from '../lib/bytesArquivo'
export { CATEGORIAS, chaveMes, reais, ROTULO_CATEGORIA, type Categoria } from './categorias'

export type Despesa = {
  id: string
  pet_id: string | null
  categoria: Categoria
  valor_centavos: number
  data: string
  anotacao: string | null
  recibo_path: string | null
  criado_em: string
}

export async function carregarDespesas(desde: string): Promise<Despesa[]> {
  const { data, error } = await supabase
    .from('despesas')
    .select('id, pet_id, categoria, valor_centavos, data, anotacao, recibo_path, criado_em')
    .gte('data', desde)
    .order('data', { ascending: false })
    .order('criado_em', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as Despesa[]
}

export async function carregarDespesa(id: string): Promise<Despesa | null> {
  const { data, error } = await supabase
    .from('despesas')
    .select('id, pet_id, categoria, valor_centavos, data, anotacao, recibo_path, criado_em')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data as Despesa | null
}

export type DespesaForm = Omit<Despesa, 'id' | 'criado_em'>

export async function salvarDespesa(id: string | null, despesa: DespesaForm): Promise<string> {
  const pedido = id
    ? supabase.from('despesas').update(despesa).eq('id', id).select('id').single()
    : supabase.from('despesas').insert(despesa).select('id').single()
  const { data, error } = await pedido
  if (error) throw new Error(error.message)
  return (data as { id: string }).id
}

export async function apagarDespesa(despesa: Despesa): Promise<void> {
  const { error } = await supabase.from('despesas').delete().eq('id', despesa.id)
  if (error) throw new Error(error.message)
  if (despesa.recibo_path) await supabase.storage.from('anexos').remove([despesa.recibo_path]).catch(() => undefined)
}

/**
 * Foto do recibo no bucket privado `anexos`, na pasta do tutor (as policies
 * exigem a primeira pasta = uid). Envia os bytes, como a foto do pet.
 */
export async function enviarRecibo(tutorId: string, uri: string, mimeType?: string): Promise<string> {
  const extensao = mimeType?.includes('png') ? 'png' : 'jpg'
  const caminho = `${tutorId}/despesas/${Date.now()}.${extensao}`
  const bytes = await lerBytesArquivo(uri)
  const { error } = await supabase.storage
    .from('anexos')
    .upload(caminho, bytes, { contentType: mimeType ?? `image/${extensao === 'jpg' ? 'jpeg' : extensao}` })
  if (error) throw new Error('Não deu para enviar a foto do recibo.')
  return caminho
}

/** Link temporário (10 min) para ver o recibo: o bucket é privado. */
export async function urlRecibo(caminho: string): Promise<string | null> {
  const { data } = await supabase.storage.from('anexos').createSignedUrl(caminho, 600)
  return data?.signedUrl ?? null
}
