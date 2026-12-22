import * as Crypto from 'expo-crypto';
import { lerBytesArquivo } from '../lib/bytesArquivo';
import { supabase } from '../lib/supabase';

/**
 * Foto do lugar enviada por quem usa o app. Entra "em análise" e só aparece
 * no mapa depois que a equipe aprova; vale a aprovada mais recente.
 */
export type FotoDoLugar = { grande: string; mini: string };
export type EnvioFoto = { status: 'em_analise' | 'aprovada' | 'recusada' | 'removida'; motivo: string | null };

const BUCKET_ENVIOS = 'lugares-envios';
const VALIDADE_MS = 10 * 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const guardadas = new Map<string, { expira: number; foto: FotoDoLugar | null }>();

/** Consulta só os lugares ainda não vistos; "sem foto" também fica guardado. */
export async function consultarFotos(ids: string[], agora = Date.now()): Promise<Record<string, FotoDoLugar>> {
  // Lugares do Google têm outro tipo de id e as próprias fotos.
  const unicos = [...new Set(ids)].filter((id) => UUID.test(id));
  const faltam = unicos.filter((id) => (guardadas.get(id)?.expira ?? 0) <= agora);
  for (let i = 0; i < faltam.length; i += 200) {
    const lote = faltam.slice(i, i + 200);
    const { data, error } = await supabase.rpc('fotos_lugares', { p_ids: lote });
    if (error) throw new Error('Fotos indisponíveis.');
    const caminhos = new Map(((data ?? []) as { lugar_id: string; caminho: string }[]).map((f) => [f.lugar_id, f.caminho]));
    for (const id of lote) {
      const caminho = caminhos.get(id);
      guardadas.set(id, { expira: agora + VALIDADE_MS, foto: caminho ? enderecos(caminho) : null });
    }
  }
  return Object.fromEntries(unicos.flatMap((id) => {
    const foto = guardadas.get(id)?.foto;
    return foto ? [[id, foto]] : [];
  }));
}

function enderecos(caminho: string): FotoDoLugar {
  const publico = (nome: string) => supabase.storage.from('lugares').getPublicUrl(nome).data.publicUrl;
  return { grande: publico(caminho), mini: publico(caminho.replace(/\.jpg$/, '-mini.jpg')) };
}

/** Situação do último envio desta conta para o lugar (null = nunca enviou). */
export async function meuEnvio(lugarId: string): Promise<EnvioFoto | null> {
  if (!UUID.test(lugarId)) return null;
  const { data, error } = await supabase
    .from('fotos_lugar')
    .select('status, motivo')
    .eq('place_id', lugarId)
    .order('criado_em', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as EnvioFoto | null;
}

export async function enviarFotoLugar(userId: string, lugarId: string, foto: { uri: string; mimeType?: string | null }): Promise<void> {
  const tipo = foto.mimeType ?? 'image/jpeg';
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(tipo)) throw new Error('Escolha uma imagem JPEG, PNG ou WebP.');
  const bytes = await lerBytesArquivo(foto.uri);
  if (!bytes.byteLength || bytes.byteLength > 5 * 1024 * 1024) throw new Error('A foto deve ter até 5 MB.');
  const caminho = `${userId}/${Crypto.randomUUID()}.${tipo === 'image/png' ? 'png' : tipo === 'image/webp' ? 'webp' : 'jpg'}`;
  const envios = supabase.storage.from(BUCKET_ENVIOS);
  const { error } = await envios.upload(caminho, bytes, { contentType: tipo, upsert: false });
  if (error) throw new Error('Não foi possível enviar a foto. Confira sua conexão e tente novamente.');
  const { error: recusa } = await supabase.rpc('enviar_foto_lugar', { p_lugar: lugarId, p_caminho: caminho });
  if (recusa) {
    // Envio recusado (limite, já em análise): o arquivo não fica para trás.
    await envios.remove([caminho]).catch(() => undefined);
    throw new Error(recusa.message);
  }
}
