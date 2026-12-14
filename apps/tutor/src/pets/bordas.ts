import { supabase } from '../lib/supabase'
import type { Conquista } from './conquistas'

/**
 * Bordas da foto do pet (BUSINESS.md 5.46): três livres, cinco liberadas por
 * uma conquista do próprio pet e o Premium abre a coleção inteira. A regra
 * vale no servidor (migração conquistas_bordas); aqui é só o que a tela mostra.
 */
export type Borda =
  | 'nenhuma' | 'ceu' | 'lilas'
  | 'saude' | 'explorador' | 'cuidadoso' | 'ouro' | 'veterano'
  | 'arco_iris' | 'noite' | 'coral' | 'esmeralda' | 'festa'

export type DesenhoBorda = {
  chave: Borda
  nome: string
  /** Cor do anel de fora; null é a foto sem borda. */
  anel: string | null
  /** Segundo anel, por dentro, nas bordas de dois tons. */
  meio?: string
  /** Conquista do pet que libera a borda no plano grátis. */
  conquista?: Conquista
  /** Só no Premium. */
  premium?: boolean
}

export const BORDAS: DesenhoBorda[] = [
  { chave: 'nenhuma', nome: 'Sem borda', anel: null },
  { chave: 'ceu', nome: 'Céu', anel: '#7CC4E8' },
  { chave: 'lilas', nome: 'Lilás', anel: '#B79AE6' },
  { chave: 'saude', nome: 'Saúde', anel: '#3FA873', conquista: 'primeira_vacina' },
  { chave: 'explorador', nome: 'Explorador', anel: '#F08A3C', conquista: 'passeios_10' },
  { chave: 'cuidadoso', nome: 'Cuidadoso', anel: '#E0527A', conquista: 'doses_30' },
  { chave: 'ouro', nome: 'Ouro', anel: '#E3B23C', meio: '#FFF0C9', conquista: 'carteirinha_completa' },
  { chave: 'veterano', nome: 'Veterano', anel: '#14506F', meio: '#E3B23C', conquista: 'um_ano' },
  { chave: 'arco_iris', nome: 'Arco-íris', anel: '#E0527A', meio: '#7CC4E8', premium: true },
  { chave: 'noite', nome: 'Noite', anel: '#151A23', meio: '#B79AE6', premium: true },
  { chave: 'coral', nome: 'Coral', anel: '#FF7A66', meio: '#FFE3CC', premium: true },
  { chave: 'esmeralda', nome: 'Esmeralda', anel: '#1F6B45', meio: '#D8F2E3', premium: true },
  { chave: 'festa', nome: 'Festa', anel: '#5B3E8A', meio: '#F2C14E', premium: true },
]

/** Desenho da borda guardada no pet; valor desconhecido (app antigo) vira sem borda. */
export function desenhoDaBorda(chave: string | null | undefined): DesenhoBorda {
  return BORDAS.find((b) => b.chave === chave) ?? BORDAS[0]
}

/** A mesma regra do servidor: livre, conquistada pelo pet ou Premium do titular. */
export function bordaLiberada(borda: DesenhoBorda, conquistas: ReadonlySet<Conquista>, premium: boolean): boolean {
  if (premium) return true
  if (borda.premium) return false
  return !borda.conquista || conquistas.has(borda.conquista)
}

/** Moldura dos cartões com a foto grande do pet (aba Pets, Início). */
export function molduraDaBorda(chave: string | null | undefined): { borderWidth: number; borderColor: string } | null {
  const { anel } = desenhoDaBorda(chave)
  return anel ? { borderWidth: 4, borderColor: anel } : null
}

export async function definirBorda(petId: string, borda: Borda): Promise<void> {
  const { error } = await supabase.from('pets').update({ borda }).eq('id', petId)
  if (error) throw new Error(error.message)
}
