import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

/**
 * Onde as pessoas param entre abrir o app e criar o primeiro lembrete.
 * Contagem anônima: cada celular soma 1 por etapa, uma vez, sem conta, sem
 * identificador e sem hora exata. Assim conta também quem desiste antes de
 * ter conta. Uma etapa só vale depois da anterior: quem já usava o app não
 * entra no meio do caminho.
 */
export const ETAPAS_CADASTRO = [
  'boas_vindas',
  'cadastro_iniciado',
  'cadastro_enviado',
  'conta_pronta',
  'pet_aberto',
  'pet_salvo',
  'primeiro_lembrete',
] as const;
/** `conta_antiga`: entrou pelo Google ou Apple e já tinha conta; não é desistência. */
export type EtapaCadastro = (typeof ETAPAS_CADASTRO)[number] | 'conta_antiga';

const CHAVE = 'petlive-etapas-cadastro';

function anterior(etapa: EtapaCadastro): EtapaCadastro | null {
  if (etapa === 'conta_antiga') return 'cadastro_enviado';
  return ETAPAS_CADASTRO[ETAPAS_CADASTRO.indexOf(etapa) - 1] ?? null;
}

type Guardado = { feitas: EtapaCadastro[]; enviadas: EtapaCadastro[] };

async function ler(): Promise<Guardado> {
  try {
    const g = JSON.parse((await AsyncStorage.getItem(CHAVE)) ?? 'null') as Guardado | null;
    return Array.isArray(g?.feitas) && Array.isArray(g.enviadas) ? g : { feitas: [], enviadas: [] };
  } catch {
    return { feitas: [], enviadas: [] };
  }
}

let vez: Promise<unknown> = Promise.resolve();

async function anotar(etapa: EtapaCadastro): Promise<void> {
  const g = await ler();
  const antes = anterior(etapa);
  if (!g.feitas.includes(etapa) && (!antes || g.feitas.includes(antes))) {
    // Uma conta nova não é também uma conta antiga, e vice-versa.
    if (etapa === 'conta_antiga' && g.feitas.includes('conta_pronta')) return;
    if (etapa === 'conta_pronta' && g.feitas.includes('conta_antiga')) return;
    g.feitas.push(etapa);
    await AsyncStorage.setItem(CHAVE, JSON.stringify(g));
  }
  // Leva também o que ficou sem internet.
  for (const e of g.feitas.filter((f) => !g.enviadas.includes(f))) {
    const { error } = await supabase.rpc('registrar_etapa_cadastro', { p_etapa: e });
    if (error) return;
    g.enviadas.push(e);
    await AsyncStorage.setItem(CHAVE, JSON.stringify(g));
  }
}

/** Marca uma etapa. Nunca atrapalha a tela: falha em silêncio e tenta de novo na próxima. */
export function etapaCadastro(etapa: EtapaCadastro): Promise<void> {
  const feito = vez.then(() => anotar(etapa)).catch(() => undefined);
  vez = feito;
  return feito;
}
