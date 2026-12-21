import { supabase } from '../lib/supabase'
import { lerBytesArquivo } from '../lib/bytesArquivo'

export type TipoDocumentoSaude = 'cartao_vacina' | 'exame' | 'receita' | 'laudo' | 'certificado'

export const ROTULOS_DOCUMENTO: Record<TipoDocumentoSaude, string> = {
  cartao_vacina: 'Cartão de vacina',
  exame: 'Exame',
  receita: 'Receita',
  laudo: 'Laudo',
  certificado: 'Certificado',
}

export const EXEMPLOS_DOCUMENTO: Record<TipoDocumentoSaude, string> = {
  cartao_vacina: 'Ex.: Carteira atualizada',
  exame: 'Ex.: Hemograma',
  receita: 'Ex.: Antibiótico da otite',
  laudo: 'Ex.: Ultrassom abdominal',
  certificado: 'Ex.: Microchip ou castração',
}

/** Extensão e tipo do arquivo a enviar: PDF, ou foto em PNG, WebP ou JPEG. */
export function formatoDoArquivo(mimeType?: string | null, nome?: string | null): { extensao: string; contentType: string } {
  const mime = (mimeType ?? '').toLowerCase()
  if (mime.includes('pdf') || /\.pdf$/i.test(nome ?? '')) return { extensao: 'pdf', contentType: 'application/pdf' }
  if (mime.includes('png')) return { extensao: 'png', contentType: 'image/png' }
  if (mime.includes('webp')) return { extensao: 'webp', contentType: 'image/webp' }
  return { extensao: 'jpg', contentType: 'image/jpeg' }
}

export const ehPdf = (caminho: string) => /\.pdf$/i.test(caminho)

export type DocumentoSaude = {
  id: string
  pet_id: string
  tutor_id: string
  tipo: TipoDocumentoSaude
  titulo: string
  realizado_em: string
  arquivo_path: string
  criado_em: string
}

export async function carregarDocumentosSaude(petId: string): Promise<DocumentoSaude[]> {
  const { data, error } = await supabase
    .from('documentos_saude')
    .select('id, pet_id, tutor_id, tipo, titulo, realizado_em, arquivo_path, criado_em')
    .eq('pet_id', petId)
    .order('realizado_em', { ascending: false })
    .order('criado_em', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as DocumentoSaude[]
}

export async function enviarDocumentoSaude(
  tutorId: string,
  petId: string,
  uri: string,
  mimeType?: string,
  nome?: string | null,
): Promise<string> {
  const { extensao, contentType } = formatoDoArquivo(mimeType, nome)
  const caminho = `${tutorId}/saude/${petId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensao}`
  const bytes = await lerBytesArquivo(uri)
  if (bytes.byteLength > 10 * 1024 * 1024) throw new Error('O arquivo deve ter no máximo 10 MB.')
  if (bytes.byteLength === 0) throw new Error('Não foi possível ler o arquivo. Escolha de novo.')
  const { error } = await supabase.storage.from('anexos').upload(caminho, bytes, { contentType })
  if (error) throw new Error('Não foi possível enviar o arquivo. Tente novamente.')
  return caminho
}

export async function salvarDocumentoSaude(
  documento: Omit<DocumentoSaude, 'id' | 'criado_em'>,
): Promise<void> {
  const { error } = await supabase.from('documentos_saude').insert(documento)
  if (error) throw new Error(error.message)
}

export async function urlDocumentoSaude(caminho: string): Promise<string> {
  const { data, error } = await supabase.storage.from('anexos').createSignedUrl(caminho, 600)
  if (error || !data?.signedUrl) throw new Error('Não foi possível abrir este documento.')
  return data.signedUrl
}

export async function apagarDocumentoSaude(documento: DocumentoSaude): Promise<void> {
  const { error } = await supabase.from('documentos_saude').delete().eq('id', documento.id)
  if (error) throw new Error('Não foi possível remover este documento.')
  await supabase.storage.from('anexos').remove([documento.arquivo_path]).catch(() => undefined)
}
