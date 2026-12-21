import { todasAsPaginas } from '../lib/paginas'
import { supabase } from '../lib/supabase'
import { CATALOGO_EMBUTIDO, type Condicao } from './condicoesCatalogo'
import { juntarCatalogo, type CondicaoPet, type DadosRegistro, type RegistroCondicao } from './condicoesRegras'
import { lerBytesArquivo } from '../lib/bytesArquivo'

let catalogoEmMemoria: Condicao[] | null = null

/**
 * Catálogo de condições: o do servidor quando responde e é válido; senão a
 * cópia embutida. Nunca falha, para o formulário abrir mesmo sem internet.
 */
export async function carregarCatalogo(): Promise<Condicao[]> {
  if (catalogoEmMemoria) return catalogoEmMemoria
  const { data, error } = await supabase.from('catalogo_condicoes').select('tipo, nome, descricao, episodio, registro, campos').order('ordem')
  if (error || !data) return CATALOGO_EMBUTIDO
  catalogoEmMemoria = juntarCatalogo(CATALOGO_EMBUTIDO, data)
  return catalogoEmMemoria
}

const COLUNAS_CONDICAO = 'id, pet_id, tipo, diagnosticada_em, veterinario, observacao, ativa, encerrada_em, criado_em'
const COLUNAS_REGISTRO = 'id, condicao_id, pet_id, registrado_em, dados, observacao, foto_path, criado_por'

/** Condições do pet, as ativas primeiro. */
export async function carregarCondicoes(petId: string): Promise<CondicaoPet[]> {
  const { data, error } = await supabase
    .from('condicoes_saude')
    .select(COLUNAS_CONDICAO)
    .eq('pet_id', petId)
    .order('ativa', { ascending: false })
    .order('criado_em', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as CondicaoPet[]
}

export async function carregarCondicao(id: string): Promise<CondicaoPet | null> {
  const { data, error } = await supabase.from('condicoes_saude').select(COLUNAS_CONDICAO).eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  return (data as CondicaoPet | null) ?? null
}

export type NovaCondicao = { tipo: string; diagnosticada_em: string | null; veterinario: string | null; observacao: string | null }

export async function criarCondicao(petId: string, nova: NovaCondicao): Promise<string> {
  const { data, error } = await supabase
    .from('condicoes_saude')
    .insert({ pet_id: petId, ...nova })
    .select('id')
    .single()
  if (error) {
    if (error.code === '23505') throw new Error('Esta condição já está em acompanhamento.')
    throw new Error(error.message)
  }
  return (data as { id: string }).id
}

/** Encerra (ou reabre) o acompanhamento; os registros continuam guardados. */
export async function definirAtiva(id: string, ativa: boolean): Promise<void> {
  const { error } = await supabase.from('condicoes_saude').update({ ativa }).eq('id', id)
  if (error) {
    if (error.code === '23505') throw new Error('Já existe um acompanhamento aberto desta condição.')
    throw new Error(error.message)
  }
}

/** Apaga a condição e todos os registros dela (cadastro feito por engano). */
export async function apagarCondicao(id: string): Promise<void> {
  const { data: fotos } = await supabase.from('condicao_registros').select('foto_path').eq('condicao_id', id).not('foto_path', 'is', null)
  const { error } = await supabase.from('condicoes_saude').delete().eq('id', id)
  if (error) throw new Error(error.message)
  const caminhos = ((fotos ?? []) as { foto_path: string }[]).map((f) => f.foto_path)
  // Só saem de verdade as fotos da pasta de quem apaga; as de outra pessoa da guarda o storage recusa.
  if (caminhos.length > 0) await supabase.storage.from('anexos').remove(caminhos).catch(() => undefined)
}

/** Registros de uma condição, do mais novo para o mais antigo. */
export async function carregarRegistros(condicaoId: string, limite = 300): Promise<RegistroCondicao[]> {
  const { data, error } = await supabase
    .from('condicao_registros')
    .select(COLUNAS_REGISTRO)
    .eq('condicao_id', condicaoId)
    .order('registrado_em', { ascending: false })
    .limit(limite)
  if (error) throw new Error(error.message)
  return (data ?? []) as RegistroCondicao[]
}

/** Registros de todas as condições do pet desde um instante (resumos da tela Minha Saúde). */
export async function carregarRegistrosDoPet(petId: string, desde: Date): Promise<RegistroCondicao[]> {
  return todasAsPaginas<RegistroCondicao>((de, ate) =>
    supabase
      .from('condicao_registros')
      .select(COLUNAS_REGISTRO)
      .eq('pet_id', petId)
      .gte('registrado_em', desde.toISOString())
      .order('registrado_em', { ascending: false })
      .order('id')
      .range(de, ate),
  )
}

export async function carregarRegistro(id: string): Promise<RegistroCondicao | null> {
  const { data, error } = await supabase.from('condicao_registros').select(COLUNAS_REGISTRO).eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  return (data as RegistroCondicao | null) ?? null
}

export type RegistroParaSalvar = { registrado_em: string; dados: DadosRegistro; observacao: string | null; foto_path: string | null }

/** Cria o registro, ou corrige o existente quando `id` vem preenchido. */
export async function salvarRegistro(condicaoId: string, registro: RegistroParaSalvar, id?: string): Promise<void> {
  const { error } = id
    ? await supabase.from('condicao_registros').update(registro).eq('id', id)
    : await supabase.from('condicao_registros').insert({ condicao_id: condicaoId, ...registro })
  if (error) throw new Error(error.message)
}

export async function apagarRegistro(registro: Pick<RegistroCondicao, 'id' | 'foto_path'>): Promise<void> {
  const { error } = await supabase.from('condicao_registros').delete().eq('id', registro.id)
  if (error) throw new Error(error.message)
  if (registro.foto_path) await removerFotoCondicao(registro.foto_path)
}

/** Foto do registro na pasta de quem envia, no bucket privado. */
export async function enviarFotoCondicao(usuarioId: string, petId: string, uri: string, mimeType?: string): Promise<string> {
  const extensao = mimeType?.includes('png') ? 'png' : mimeType?.includes('webp') ? 'webp' : 'jpg'
  const caminho = `${usuarioId}/condicoes/${petId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensao}`
  const bytes = await lerBytesArquivo(uri)
  if (bytes.byteLength > 10 * 1024 * 1024) throw new Error('A foto deve ter no máximo 10 MB.')
  const { error } = await supabase.storage
    .from('anexos')
    .upload(caminho, bytes, { contentType: mimeType ?? `image/${extensao === 'jpg' ? 'jpeg' : extensao}` })
  if (error) throw new Error('Não deu para enviar a foto. Tente de novo.')
  return caminho
}

export async function removerFotoCondicao(caminho: string): Promise<void> {
  await supabase.storage.from('anexos').remove([caminho]).catch(() => undefined)
}

/** Endereços assinados das fotos, por caminho. */
export async function urlsFotosCondicao(caminhos: string[]): Promise<Record<string, string>> {
  if (caminhos.length === 0) return {}
  const { data } = await supabase.storage.from('anexos').createSignedUrls(caminhos, 3600)
  return Object.fromEntries((data ?? []).flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl] as const] : [])))
}

export type Tratamento = { id: string; nome: string; dose: string; tipo: 'remedio' | 'suplemento'; condicao_id: string | null }

/** Remédios e suplementos em uso do pet, com a condição a que cada um está ligado. */
export async function carregarTratamentos(petId: string): Promise<Tratamento[]> {
  const { data, error } = await supabase
    .from('medications')
    .select('id, nome, dose, tipo, condicao_id')
    .eq('pet_id', petId)
    .eq('ativo', true)
    .order('nome')
  if (error) throw new Error(error.message)
  return ((data ?? []) as Tratamento[]).map((t) => ({ ...t, tipo: t.tipo === 'suplemento' ? 'suplemento' : 'remedio' }))
}

/** Liga o tratamento à condição, ou solta quando `condicaoId` é null. */
export async function ligarTratamento(tratamentoId: string, condicaoId: string | null): Promise<void> {
  const { error } = await supabase.from('medications').update({ condicao_id: condicaoId }).eq('id', tratamentoId)
  if (error) throw new Error(error.message)
}
