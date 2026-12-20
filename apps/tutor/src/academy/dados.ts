import { useCallback, useEffect, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from '../lib/supabase'
import { ARTIGOS_EMBUTIDOS } from './artigos'
import { artigoValido, juntarArtigos, type Artigo } from './regras'

/**
 * Artigos da Academy: os do app mais os publicados no servidor, guardados
 * no aparelho para ler sem internet. Sem rede, fica o que já foi baixado.
 */
const CHAVE = 'petlive:academy:artigos'
const CHAVE_SALVOS = 'petlive:academy:salvos'
const COLUNAS = 'id, categoria, titulo, resumo, corpo, especies, idade_min_meses, idade_max_meses, condicoes, racas, minutos, revisado_por, crmv, atualizado_em'

async function guardados(): Promise<Artigo[]> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE)
    const lista: unknown = bruto ? JSON.parse(bruto) : []
    return Array.isArray(lista) ? lista.filter(artigoValido) : []
  } catch {
    return []
  }
}

/** Baixa os publicados e guarda. Devolve null quando não deu (sem rede, por exemplo). */
async function baixar(): Promise<Artigo[] | null> {
  const { data, error } = await supabase.from('academy_artigos').select(COLUNAS).eq('publicado', true).order('titulo').limit(500)
  if (error) return null
  const lista = ((data ?? []) as unknown[])
    .map((a) => {
      const x = a as Artigo
      return { ...x, atualizado_em: String(x.atualizado_em).slice(0, 10) }
    })
    .filter(artigoValido)
  await AsyncStorage.setItem(CHAVE, JSON.stringify(lista))
  return lista
}

/** Lista em uso nas telas: começa no app + guardados e atualiza em segundo plano. */
export function useArtigos(): Artigo[] {
  const [artigos, setArtigos] = useState<Artigo[]>(() => juntarArtigos(ARTIGOS_EMBUTIDOS, []))
  useEffect(() => {
    let vivo = true
    guardados().then((g) => vivo && setArtigos(juntarArtigos(ARTIGOS_EMBUTIDOS, g)))
    baixar().then((b) => vivo && b && setArtigos(juntarArtigos(ARTIGOS_EMBUTIDOS, b)), () => undefined)
    return () => {
      vivo = false
    }
  }, [])
  return artigos
}

/** Artigos salvos pelo tutor ("Ler depois"), só no aparelho. */
export function useSalvos(): { salvos: string[]; alternar: (id: string) => void } {
  const [salvos, setSalvos] = useState<string[]>([])
  useEffect(() => {
    AsyncStorage.getItem(CHAVE_SALVOS).then(
      (b) => {
        const lista: unknown = b ? JSON.parse(b) : []
        if (Array.isArray(lista)) setSalvos(lista.filter((x): x is string => typeof x === 'string'))
      },
      () => undefined,
    )
  }, [])
  const alternar = useCallback((id: string) => {
    setSalvos((atual) => {
      const nova = atual.includes(id) ? atual.filter((x) => x !== id) : [id, ...atual]
      AsyncStorage.setItem(CHAVE_SALVOS, JSON.stringify(nova)).catch(() => undefined)
      return nova
    })
  }, [])
  return { salvos, alternar }
}

/** Tipos das condições ativas do pet, para os artigos "Para o pet". Sem rede, lista vazia. */
export async function condicoesAtivas(petId: string): Promise<string[]> {
  const { data, error } = await supabase.from('condicoes_saude').select('tipo').eq('pet_id', petId).eq('ativa', true)
  if (error) return []
  return (data ?? []).map((c: { tipo: string }) => c.tipo)
}
