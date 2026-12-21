import { supabase } from '../lib/supabase'
import type { Lado, Marcacao, RegistroMarcacao } from './corpoRegras'
import { lerBytesArquivo } from '../lib/bytesArquivo'

const COLUNAS_MARCACAO = 'id, pet_id, lado, x, y, regiao, tipo, descricao, notada_em, resolvida_em, criado_em'
const COLUNAS_REGISTRO = 'id, marcacao_id, pet_id, data, tamanho_mm, observacao, foto_path, criado_por'

type LinhaMarcacao = Omit<Marcacao, 'x' | 'y'> & { x: number | string; y: number | string }
type LinhaRegistro = Omit<RegistroMarcacao, 'tamanho_mm'> & { tamanho_mm: number | string | null }

// numeric chega como texto pelo PostgREST.
const lerMarcacao = (l: LinhaMarcacao): Marcacao => ({ ...l, x: Number(l.x), y: Number(l.y) })
const lerRegistro = (l: LinhaRegistro): RegistroMarcacao => ({ ...l, tamanho_mm: l.tamanho_mm == null ? null : Number(l.tamanho_mm) })

/** Marcações do pet, as mais novas primeiro. */
export async function carregarMarcacoes(petId: string): Promise<Marcacao[]> {
  const { data, error } = await supabase.from('marcacoes_corpo').select(COLUNAS_MARCACAO).eq('pet_id', petId).order('criado_em', { ascending: false })
  if (error) throw new Error(error.message)
  return ((data ?? []) as LinhaMarcacao[]).map(lerMarcacao)
}

/** Acompanhamentos de todas as marcações do pet (resumos do mapa). */
export async function carregarRegistrosDoPet(petId: string): Promise<RegistroMarcacao[]> {
  const { data, error } = await supabase.from('marcacao_registros').select(COLUNAS_REGISTRO).eq('pet_id', petId).order('data').order('criado_em').limit(2000)
  if (error) throw new Error(error.message)
  return ((data ?? []) as LinhaRegistro[]).map(lerRegistro)
}

export async function carregarMarcacao(id: string): Promise<{ marcacao: Marcacao; registros: RegistroMarcacao[] } | null> {
  const [m, r] = await Promise.all([
    supabase.from('marcacoes_corpo').select(COLUNAS_MARCACAO).eq('id', id).maybeSingle(),
    supabase.from('marcacao_registros').select(COLUNAS_REGISTRO).eq('marcacao_id', id).order('data').order('criado_em'),
  ])
  if (m.error) throw new Error(m.error.message)
  if (r.error) throw new Error(r.error.message)
  if (!m.data) return null
  return { marcacao: lerMarcacao(m.data as LinhaMarcacao), registros: ((r.data ?? []) as LinhaRegistro[]).map(lerRegistro) }
}

export type NovaMarcacao = { lado: Lado; x: number; y: number; regiao: string; tipo: string; descricao: string | null; notada_em: string }
export type NovoRegistro = { data: string; tamanho_mm: number | null; observacao: string | null; foto_path: string | null }

/**
 * Cria a marcação e, quando há medida, anotação ou foto, o primeiro
 * acompanhamento. Se o acompanhamento falhar, a marcação recém-criada sai,
 * para não ficar um ponto no mapa sem o que o tutor preencheu.
 */
export async function criarMarcacao(petId: string, nova: NovaMarcacao, primeiro: NovoRegistro | null): Promise<string> {
  const { data, error } = await supabase.from('marcacoes_corpo').insert({ pet_id: petId, ...nova }).select('id').single()
  if (error) throw new Error(error.message)
  const id = (data as { id: string }).id
  if (primeiro) {
    const { error: erroRegistro } = await supabase.from('marcacao_registros').insert({ marcacao_id: id, ...primeiro })
    if (erroRegistro) {
      await supabase.from('marcacoes_corpo').delete().eq('id', id)
      throw new Error(erroRegistro.message)
    }
  }
  return id
}

export async function criarRegistro(marcacaoId: string, registro: NovoRegistro): Promise<void> {
  const { error } = await supabase.from('marcacao_registros').insert({ marcacao_id: marcacaoId, ...registro })
  if (error) throw new Error(error.message)
}

export async function apagarRegistro(registro: Pick<RegistroMarcacao, 'id' | 'foto_path'>): Promise<void> {
  const { error } = await supabase.from('marcacao_registros').delete().eq('id', registro.id)
  if (error) throw new Error(error.message)
  if (registro.foto_path) await removerFotoCorpo(registro.foto_path)
}

/** Marca como resolvida na data dada, ou reabre com null. */
export async function definirResolvida(id: string, resolvidaEm: string | null): Promise<void> {
  const { error } = await supabase.from('marcacoes_corpo').update({ resolvida_em: resolvidaEm }).eq('id', id)
  if (error) throw new Error(error.message)
}

/** Apaga a marcação com os acompanhamentos e as fotos. */
export async function apagarMarcacao(id: string, registros: Pick<RegistroMarcacao, 'foto_path'>[]): Promise<void> {
  const { error } = await supabase.from('marcacoes_corpo').delete().eq('id', id)
  if (error) throw new Error(error.message)
  const caminhos = registros.flatMap((r) => (r.foto_path ? [r.foto_path] : []))
  // Só saem de verdade as fotos da pasta de quem apaga; as de outra pessoa da guarda o storage recusa.
  if (caminhos.length > 0) await supabase.storage.from('anexos').remove(caminhos).catch(() => undefined)
}

/** Foto da marcação na pasta de quem envia, no bucket privado. */
export async function enviarFotoCorpo(usuarioId: string, petId: string, uri: string, mimeType?: string): Promise<string> {
  const extensao = mimeType?.includes('png') ? 'png' : mimeType?.includes('webp') ? 'webp' : 'jpg'
  const caminho = `${usuarioId}/corpo/${petId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensao}`
  const bytes = await lerBytesArquivo(uri)
  if (bytes.byteLength > 10 * 1024 * 1024) throw new Error('A foto deve ter no máximo 10 MB.')
  const { error } = await supabase.storage
    .from('anexos')
    .upload(caminho, bytes, { contentType: mimeType ?? `image/${extensao === 'jpg' ? 'jpeg' : extensao}` })
  if (error) throw new Error('Não deu para enviar a foto. Tente de novo.')
  return caminho
}

export async function removerFotoCorpo(caminho: string): Promise<void> {
  await supabase.storage.from('anexos').remove([caminho]).catch(() => undefined)
}

/** Endereços assinados das fotos, por caminho. */
export async function urlsFotosCorpo(caminhos: string[]): Promise<Record<string, string>> {
  if (caminhos.length === 0) return {}
  const { data } = await supabase.storage.from('anexos').createSignedUrls(caminhos, 3600)
  return Object.fromEntries((data ?? []).flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl] as const] : [])))
}
