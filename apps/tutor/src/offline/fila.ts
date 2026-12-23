import AsyncStorage from '@react-native-async-storage/async-storage';
import { ehErroDeRede } from '../lib/cacheOffline';
import { sessaoGuardada } from '../lib/sessaoGuardada';
import { apagarFotoGuardada } from './fotoPendente';
import type { DadosDiario } from '../saude/diarioRegras';

/**
 * Fila do que foi registrado sem internet (remédio dado, peso e diário).
 * Fica no aparelho, separada por conta, e vai para o servidor quando a
 * conexão volta (src/offline/enviar.ts). Cada tipo tem uma chave: registrar
 * de novo a mesma coisa troca o item em vez de repetir. As leituras destes
 * três usam `.retry(false)`: sem internet, as novas tentativas do supabase-js
 * segurariam a tela por até 7 segundos antes de a fila assumir.
 */
export type DadosFila = {
  peso: { petId: string; kg: number; dia: string };
  dose: { medicationId: string; previstaPara: string; dadaEm: string; origem: 'app' | 'notificacao' | 'widget' };
  diario: {
    petId: string;
    data: string;
    /** Como o dia estava antes da edição: só o que mudou vai para o servidor. */
    base: DadosDiario;
    dados: DadosDiario;
    /** Foto nova, copiada para a pasta do app. */
    foto?: { uri: string; mimeType?: string } | null;
  };
};
export type TipoFila = keyof DadosFila;
export type ItemFila = {
  [T in TipoFila]: { id: string; tipo: T; chave: string; dados: DadosFila[T]; criado_em: string; erro?: string };
}[TipoFila];
export type ItemDe<T extends TipoFila> = Extract<ItemFila, { tipo: T }>;

const PREFIXO = 'petlive-fila:';
export type EstadoFila = { total: number; recusados: number };

let estado: EstadoFila = { total: 0, recusados: 0 };
const ouvintes = new Set<() => void>();
export const estadoFila = () => estado;
export function ouvirFila(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}
function publicar(itens: ItemFila[]) {
  const novo = { total: itens.length, recusados: itens.filter((i) => i.erro).length };
  if (novo.total === estado.total && novo.recusados === estado.recusados) return;
  estado = novo;
  ouvintes.forEach((o) => o());
}

export async function donoDaFila(): Promise<string | null> {
  return (await sessaoGuardada())?.user.id ?? null;
}

async function ler(dono: string): Promise<ItemFila[]> {
  try {
    const lista = JSON.parse((await AsyncStorage.getItem(PREFIXO + dono)) ?? '[]');
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

// Uma alteração por vez: duas gravações juntas perderiam um registro.
let vez: Promise<unknown> = Promise.resolve();
function alterar(dono: string, mudar: (itens: ItemFila[]) => ItemFila[]): Promise<void> {
  const feito = vez.then(async () => {
    const itens = mudar(await ler(dono));
    if (itens.length) await AsyncStorage.setItem(PREFIXO + dono, JSON.stringify(itens));
    else await AsyncStorage.removeItem(PREFIXO + dono);
    publicar(itens);
  });
  vez = feito.catch(() => undefined);
  return feito;
}

/** Itens à espera de envio da conta deste aparelho. */
export async function itensDaFila(): Promise<ItemFila[]> {
  const dono = await donoDaFila();
  if (!dono) {
    publicar([]);
    return [];
  }
  await vez;
  const itens = await ler(dono);
  publicar(itens);
  return itens;
}

export async function itensDoTipo<T extends TipoFila>(tipo: T): Promise<ItemDe<T>[]> {
  return (await itensDaFila()).filter((i) => i.tipo === tipo) as ItemDe<T>[];
}

/** Guarda no aparelho para enviar depois. `juntar` recebe o que já esperava com a mesma chave. */
export async function guardarNaFila<T extends TipoFila>(
  tipo: T,
  chave: string,
  dados: DadosFila[T],
  juntar: (anterior: DadosFila[T], novo: DadosFila[T]) => DadosFila[T] = (_anterior, novo) => novo,
): Promise<void> {
  const dono = await donoDaFila();
  if (!dono) throw new Error('Sua sessão expirou. Entre de novo na conta.');
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await alterar(dono, (itens) => {
    const anterior = itens.find((i) => i.tipo === tipo && i.chave === chave);
    const item = {
      id,
      tipo,
      chave,
      dados: anterior ? juntar(anterior.dados as DadosFila[T], dados) : dados,
      criado_em: new Date().toISOString(),
    } as ItemFila;
    return anterior ? itens.map((i) => (i === anterior ? item : i)) : [...itens, item];
  });
}

/** Troca ou tira um item. Se ele mudou enquanto era enviado (outro id), fica como está. */
export async function mudarItem(dono: string, id: string, mudar: (item: ItemFila) => ItemFila | null): Promise<void> {
  await alterar(dono, (itens) => itens.flatMap((i) => (i.id === id ? (mudar(i) ?? []) : [i])));
}

export async function descartar(filtro: (item: ItemFila) => boolean): Promise<void> {
  const dono = await donoDaFila();
  if (!dono) return;
  await alterar(dono, (itens) => {
    for (const i of itens) if (i.tipo === 'diario' && filtro(i)) apagarFotoGuardada(i.dados.foto?.uri);
    return itens.filter((i) => !filtro(i));
  });
}

/** Ao sair da conta: nada desta conta fica esperando no aparelho. */
export async function descartarTudo(dono: string): Promise<void> {
  await alterar(dono, (itens) => {
    for (const i of itens) if (i.tipo === 'diario') apagarFotoGuardada(i.dados.foto?.uri);
    return [];
  }).catch(() => undefined);
}

/** Os recusados voltam para a vez, para tentar de novo. */
export async function reativarRecusados(): Promise<void> {
  const dono = await donoDaFila();
  if (dono) await alterar(dono, (itens) => itens.map(({ erro: _erro, ...i }) => i as ItemFila));
}

/** O servidor recusou de vez (regra ou permissão), em vez de falta de rede, sessão ou servidor fora do ar. */
export function recusaDefinitiva(e: unknown): boolean {
  const { code, message } = (e ?? {}) as { code?: unknown; message?: unknown };
  if (typeof message === 'string' && ehErroDeRede(message)) return false;
  return typeof code === 'string' && /^(22|23|42|P0)/.test(code);
}

/** Erro de falta de rede, venha ele como Error ou como objeto do Supabase. */
export function semRedeNoErro(e: unknown): boolean {
  const mensagem = (e as { message?: unknown } | null)?.message;
  return typeof mensagem === 'string' && ehErroDeRede(mensagem);
}
