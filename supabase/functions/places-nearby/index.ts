// PetLive: lugares pet por perto no Google (BUSINESS.md 5.15 e 5.19).
// Pedido: { lat, lng, categoria, raioKm? } -> { lugares: LugarGoogle[] }
import {
  CATEGORIAS,
  ErroLugares,
  buscarPorPerto,
  clienteDoUsuario,
  consumirCota,
  lerCorpo,
  numero,
  resposta,
  respostaDeErro,
  type Categoria,
} from '../_shared/lugares.ts';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { acharVinculos } from '../_shared/mesmo-negocio.ts';
import { chaveServico } from '../_shared/chaves.ts';

/**
 * Liga os lugares do Google aos lugares próprios do PetLive por perto
 * (places.google_place_id). Erro aqui nunca atrapalha a busca.
 */
async function vincular(cliente: SupabaseClient, centro: { lat: number; lng: number }, raioKm: number, lugares: { id: string; nome: string; lat: number; lng: number }[]) {
  const chave = chaveServico();
  if (!chave || !lugares.length) return;
  try {
    const { data, error } = await cliente.rpc('lugares_proprios_por_perto', {
      p_lat: centro.lat, p_lng: centro.lng, p_raio_km: Math.min(raioKm + 0.2, 50),
    });
    if (error || !data?.length) return;
    const pares = acharVinculos(lugares, data).slice(0, 100);
    if (!pares.length) return;
    const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', chave, { auth: { persistSession: false } });
    await admin.rpc('vincular_lugares_google', { p_pares: pares });
  } catch {
    // Vínculo é só uma melhoria: a próxima busca tenta de novo.
  }
}

Deno.serve(async (req) => {
  try {
    const corpo = await lerCorpo<{ lat: unknown; lng: unknown; categoria: unknown; raioKm?: unknown }>(req);
    const categoria = corpo.categoria as Categoria;
    if (!CATEGORIAS.includes(categoria)) throw new ErroLugares('pedido', 'Categoria inválida.');
    const lat = numero(corpo.lat, 'lat');
    const lng = numero(corpo.lng, 'lng');
    const raioKm = corpo.raioKm === undefined ? 5 : numero(corpo.raioKm, 'raioKm');

    const cliente = clienteDoUsuario(req);
    await consumirCota(cliente, 'nearby');
    const lugares = await buscarPorPerto({ categoria, lat, lng, raioKm });
    // Depois da resposta quando o runtime deixa (EdgeRuntime.waitUntil), sem atrasar o mapa.
    const tarefa = vincular(cliente, { lat, lng }, raioKm, lugares);
    const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
    if (runtime?.waitUntil) runtime.waitUntil(tarefa);
    else await tarefa;
    return resposta({ lugares });
  } catch (e) {
    return respostaDeErro(e);
  }
});
