import type { NomeIcone } from '../components/Icone'
import { supabase } from '../lib/supabase'

/**
 * Conquistas do pet (BUSINESS.md 5.46): marcos que ficam para sempre, ao
 * contrário dos selos de cuidado. Sem ranking, sem pontos e sem cobrança.
 */
export type Conquista =
  | 'primeira_vacina' | 'primeira_pesagem' | 'primeira_consulta' | 'primeiro_marco'
  | 'primeiro_passeio' | 'passeios_10' | 'doses_30' | 'carteirinha_completa' | 'um_ano'

export const CONQUISTAS: { chave: Conquista; rotulo: string; como: string; icone: NomeIcone; fundo: string }[] = [
  { chave: 'primeira_vacina', rotulo: 'Primeira vacina', como: 'Registre uma vacina', icone: 'vacina', fundo: '#D8F2E3' },
  { chave: 'primeira_pesagem', rotulo: 'Primeira pesagem', como: 'Registre o peso', icone: 'calculadora', fundo: '#FFF0C9' },
  { chave: 'primeira_consulta', rotulo: 'Primeira consulta', como: 'Registre uma consulta', icone: 'cruz', fundo: '#FDE0E6' },
  { chave: 'primeiro_marco', rotulo: 'Primeira memória', como: 'Adicione um marco na linha do tempo', icone: 'coracao', fundo: '#EADCFB' },
  { chave: 'primeiro_passeio', rotulo: 'Primeiro passeio', como: 'Conclua um passeio com GPS', icone: 'pata', fundo: '#E0F1FA' },
  { chave: 'passeios_10', rotulo: '10 passeios', como: 'Conclua 10 passeios com GPS', icone: 'pata', fundo: '#FFE3CC' },
  { chave: 'doses_30', rotulo: '30 doses dadas', como: 'Confirme 30 doses de remédio', icone: 'capsula', fundo: '#FDE0E6' },
  { chave: 'carteirinha_completa', rotulo: 'Carteirinha completa', como: 'Foto, dados, vacina, alergias e veterinário', icone: 'carteirinha', fundo: '#FFF0C9' },
  { chave: 'um_ano', rotulo: '1 ano juntos', como: 'Um ano de cuidados no PetLive', icone: 'escudo', fundo: '#E0F1FA' },
]

export type EstadoConquistas = {
  /** Conquista -> quando foi conquistada (ISO). */
  conquistas: Map<Conquista, string>
  /** Conquistadas agora, nesta conferência: a tela comemora. */
  novas: Conquista[]
  borda: string
  /** Premium do titular do pet (vale também para a família). */
  premium: boolean
}

const VALIDAS = new Set<string>(CONQUISTAS.map((c) => c.chave))

/** Confere a resposta do servidor; o que este app não conhece (versão antiga) fica de fora. */
export function lerEstadoConquistas(valor: unknown): EstadoConquistas {
  if (!valor || typeof valor !== 'object') throw new Error('Resposta de conquistas inválida.')
  const d = valor as Record<string, unknown>
  if (!Array.isArray(d.conquistas) || !Array.isArray(d.novas) || typeof d.borda !== 'string' || typeof d.premium !== 'boolean') {
    throw new Error('Resposta de conquistas inválida.')
  }
  const conquistas = new Map<Conquista, string>()
  for (const item of d.conquistas as { codigo?: unknown; em?: unknown }[]) {
    if (typeof item?.codigo === 'string' && typeof item.em === 'string' && VALIDAS.has(item.codigo)) {
      conquistas.set(item.codigo as Conquista, item.em)
    }
  }
  const novas = (d.novas as unknown[]).filter((c): c is Conquista => typeof c === 'string' && VALIDAS.has(c))
  return { conquistas, novas, borda: d.borda, premium: d.premium }
}

/** Registra no servidor as conquistas novas do pet e devolve o estado da tela. */
export async function conferirConquistas(petId: string): Promise<EstadoConquistas> {
  const { data, error } = await supabase.rpc('conferir_conquistas', { p_pet: petId })
  if (error) throw new Error(error.message)
  return lerEstadoConquistas(data)
}
