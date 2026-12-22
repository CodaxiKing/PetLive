import * as Location from 'expo-location';
// Só os tipos: as regras rodam no servidor (função "clima").
import type { Nivel, Resumo, Situacao } from '../../../../supabase/functions/_shared/clima';
import { supabase } from '../lib/supabase';
import type { Cidade } from './cidades';

export type { Nivel, Resumo, Situacao };
export type Clima = { regiao: { nome: string; origem: 'celular' | 'cidade' }; resumo: Resumo; atualizado_em: string };
export type PrefsClima = {
  nome: string; origem: 'celular' | 'cidade'; atualizado_em: string;
  calor: boolean; extremo: boolean; chuva: boolean; frio: boolean; hora_manha: 6 | 7 | 8; pets_desligados: string[];
};

const VALIDADE = 10 * 60_000;
let guardado: { tutor: string; em: number; clima: Clima | null } | null = null;

export function esquecerClima(): void {
  guardado = null;
}

/** Tempo na região do tutor; null quando ele ainda não escolheu a região. */
export async function carregarClima(tutorId: string, forcar = false): Promise<Clima | null> {
  if (!forcar && guardado?.tutor === tutorId && Date.now() - guardado.em < VALIDADE) return guardado.clima;
  const { data, error } = await supabase.functions.invoke<{ regiao: Clima['regiao'] | null } & Partial<Clima>>('clima', { body: {} });
  if (error) {
    const contexto = (error as { context?: Response }).context;
    const corpo: { mensagem?: string } = typeof contexto?.json === 'function' ? await contexto.json().catch(() => ({})) : {};
    throw new Error(corpo.mensagem ?? 'Não deu para consultar o tempo. Confira a internet e tente de novo.');
  }
  if (!data || !('regiao' in data) || (data.regiao && !data.resumo)) throw new Error('Não deu para consultar o tempo. Tente de novo em instantes.');
  const clima = data.regiao ? (data as Clima) : null;
  guardado = { tutor: tutorId, em: Date.now(), clima };
  return clima;
}

export async function carregarPrefsClima(tutorId: string): Promise<PrefsClima | null> {
  const { data, error } = await supabase
    .from('clima_prefs')
    .select('nome, origem, atualizado_em, calor, extremo, chuva, frio, hora_manha, pets_desligados')
    .eq('tutor_id', tutorId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as PrefsClima | null;
}

export async function salvarPrefsClima(p: PrefsClima): Promise<void> {
  const { error } = await supabase.rpc('clima_prefs_salvar', {
    p_calor: p.calor, p_extremo: p.extremo, p_chuva: p.chuva, p_frio: p.frio, p_hora: p.hora_manha, p_pets_desligados: p.pets_desligados,
  });
  if (error) throw new Error(error.message);
}

export async function desligarClima(): Promise<void> {
  const { error } = await supabase.rpc('clima_desligar');
  if (error) throw new Error(error.message);
  esquecerClima();
}

async function definir(lat: number, lng: number, nome: string, origem: 'celular' | 'cidade', fuso?: string): Promise<void> {
  // Sai do aparelho só a região aproximada (grade de 0,05 grau, perto de 5 km).
  const { error } = await supabase.rpc('clima_regiao_definir', {
    p_lat: Math.round(lat * 20) / 20, p_lng: Math.round(lng * 20) / 20, p_nome: nome, p_origem: origem,
    p_fuso: fuso ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
  });
  if (error) throw new Error(error.message);
  esquecerClima();
}

export function usarCidade(c: Cidade): Promise<void> {
  return definir(c.lat, c.lng, `${c.nome}, ${c.uf}`, 'cidade', c.fuso);
}

async function definirPelaPosicao(coords: { latitude: number; longitude: number }): Promise<void> {
  const [e] = await Location.reverseGeocodeAsync(coords).catch(() => []);
  const nome = [...new Set([e?.district, e?.city ?? e?.subregion].filter(Boolean))].join(', ');
  await definir(coords.latitude, coords.longitude, nome || 'Sua região', 'celular');
}

export async function usarLocalizacaoDoCelular(): Promise<void> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error('Autorize a localização nas configurações do aparelho ou escolha uma cidade.');
  if (!(await Location.hasServicesEnabledAsync())) throw new Error('Ative a localização do aparelho ou escolha uma cidade.');
  const posicao = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => {
    throw new Error('Não deu para achar a sua região. Tente de novo ou escolha uma cidade.');
  });
  await definirPelaPosicao(posicao.coords);
}

/** A região do celular está velha o bastante para conferir de novo? */
export function precisaAtualizar(p: Pick<PrefsClima, 'origem' | 'atualizado_em'>, agora = Date.now()): boolean {
  return p.origem === 'celular' && agora - Date.parse(p.atualizado_em) > 6 * 3600_000;
}

/**
 * Ao abrir o app: acompanha a viagem do tutor com a última posição que o
 * aparelho já conhece. Nunca pede permissão nem liga o GPS.
 */
export async function atualizarRegiaoAoAbrir(tutorId: string): Promise<void> {
  const prefs = await carregarPrefsClima(tutorId);
  if (!prefs || !precisaAtualizar(prefs)) return;
  const { granted } = await Location.getForegroundPermissionsAsync();
  if (!granted) return;
  const posicao = await Location.getLastKnownPositionAsync({ maxAge: 3600_000, requiredAccuracy: 5000 });
  if (posicao) await definirPelaPosicao(posicao.coords);
}
