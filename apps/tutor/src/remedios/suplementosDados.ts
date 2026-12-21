import { supabase } from '../lib/supabase'
import { carregarDosesHoje, emTratamentoHoje, garantirDosesHoje, type DoseHoje } from './doses'
import type { ObservacaoSuplemento, TipoObservacao } from './suplementoObs'
import type { ProdutoConhecido, RegistroSuplemento } from './suplementos'
import { normalizarHorarios, type Remedio } from './types'
import { lerBytesArquivo } from '../lib/bytesArquivo'

type Linha = Omit<Remedio, 'horarios'> & { horarios: (string | number)[] | null }

const numero = (v: unknown): number | null => (v == null ? null : Number(v))

/** Normaliza horários ('08:00:00' -> '08:00') e os numeric, que podem chegar como texto. */
function lerLinha(l: Linha): Remedio {
  return {
    ...l,
    horarios: normalizarHorarios(l.horarios),
    estoque_atual: numero(l.estoque_atual),
    embalagem_qtd: numero(l.embalagem_qtd),
    qtd_por_dose: numero(l.qtd_por_dose),
  }
}

export type DadosSuplementos = { lista: Remedio[]; doses: DoseHoje[] }

/** Suplementos do pet (em uso e encerrados) e as doses de hoje dos que estão em uso. */
export async function carregarSuplementos(petId: string): Promise<DadosSuplementos> {
  const { data, error } = await supabase
    .from('medications')
    .select('*')
    .eq('pet_id', petId)
    .eq('tipo', 'suplemento')
    .order('criado_em', { ascending: false })
  if (error) throw new Error(error.message)

  const lista = ((data ?? []) as Linha[]).map(lerLinha)
  const emUso = lista.filter((s) => s.ativo && emTratamentoHoje(s))
  // Gerar as doses de hoje é escrita: sem internet segue com o que já existe.
  await garantirDosesHoje(emUso).catch(() => undefined)
  const doses = await carregarDosesHoje(emUso.map((s) => s.id))
  return { lista, doses }
}

/** Último produto da conta com este código de barras (a RLS limita aos pets visíveis). */
export async function produtoPorCodigo(codigo: string): Promise<ProdutoConhecido | null> {
  const { data, error } = await supabase
    .from('medications')
    .select('nome, categoria, estoque_unidade, embalagem_qtd, qtd_por_dose')
    .eq('codigo_barras', codigo)
    .order('criado_em', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return { ...data, embalagem_qtd: numero(data.embalagem_qtd), qtd_por_dose: numero(data.qtd_por_dose) } as ProdutoConhecido
}

export async function criarSuplemento(registro: RegistroSuplemento): Promise<void> {
  const { error } = await supabase.from('medications').insert(registro)
  if (error) throw new Error(error.message)
}

/** Grava o estoque depois de repor (ou de corrigir a contagem). */
export async function gravarEstoque(id: string, estoque: number): Promise<void> {
  const { error } = await supabase.from('medications').update({ estoque_atual: estoque }).eq('id', id)
  if (error) throw new Error(error.message)
}

/** Para de usar, mantendo o histórico de doses. */
export async function encerrarSuplemento(id: string): Promise<void> {
  const { error } = await supabase.from('medications').update({ ativo: false }).eq('id', id)
  if (error) throw new Error(error.message)
}

/** Foto da embalagem na pasta de quem envia, no bucket privado. */
export async function enviarFotoEmbalagem(usuarioId: string, petId: string, uri: string, mimeType?: string): Promise<string> {
  const extensao = mimeType?.includes('png') ? 'png' : mimeType?.includes('webp') ? 'webp' : 'jpg'
  const caminho = `${usuarioId}/suplementos/${petId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensao}`
  const bytes = await lerBytesArquivo(uri)
  if (bytes.byteLength > 10 * 1024 * 1024) throw new Error('A foto deve ter no máximo 10 MB.')
  const { error } = await supabase.storage
    .from('anexos')
    .upload(caminho, bytes, { contentType: mimeType ?? `image/${extensao === 'jpg' ? 'jpeg' : extensao}` })
  if (error) throw new Error('Não deu para enviar a foto. Tente de novo.')
  return caminho
}

export async function removerFotoEmbalagem(caminho: string): Promise<void> {
  await supabase.storage.from('anexos').remove([caminho]).catch(() => undefined)
}

/** Endereços assinados das fotos de embalagem, por caminho. */
export async function urlsFotosEmbalagem(caminhos: string[]): Promise<Record<string, string>> {
  if (caminhos.length === 0) return {}
  const { data } = await supabase.storage.from('anexos').createSignedUrls(caminhos, 3600)
  return Object.fromEntries((data ?? []).flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl] as const] : [])))
}

/** Um suplemento pelo id (tela de efeitos e resultados). */
export async function carregarSuplemento(id: string): Promise<Remedio | null> {
  const { data, error } = await supabase.from('medications').select('*').eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  return data ? lerLinha(data as Linha) : null
}

export async function carregarObservacoes(medicationId: string): Promise<ObservacaoSuplemento[]> {
  const { data, error } = await supabase
    .from('suplemento_observacoes')
    .select('id, medication_id, pet_id, tipo, data, texto, criado_por')
    .eq('medication_id', medicationId)
    .order('data', { ascending: false })
    .order('criado_em', { ascending: false })
    .limit(200)
  if (error) throw new Error(error.message)
  return (data ?? []) as ObservacaoSuplemento[]
}

export async function criarObservacao(suplemento: Pick<Remedio, 'id' | 'pet_id'>, observacao: { tipo: TipoObservacao; texto: string; data: string }): Promise<void> {
  const { error } = await supabase.from('suplemento_observacoes').insert({ medication_id: suplemento.id, pet_id: suplemento.pet_id, ...observacao })
  if (error) throw new Error(error.message)
}

export async function apagarObservacao(id: string): Promise<void> {
  const { error } = await supabase.from('suplemento_observacoes').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
