import { useCallback, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { carregarCuidadores, type Cuidadores } from './guarda'

/**
 * Quem cuida de cada pet, recarregado quando a tela volta. Sem internet ou com
 * a guarda pausada o pet fica de fora e a tela segue sem o nome das pessoas.
 */
export function useCuidadores(petIds: string[]): Record<string, Cuidadores> {
  const [porPet, setPorPet] = useState<Record<string, Cuidadores>>({})
  const chave = [...new Set(petIds)].sort().join(',')
  useFocusEffect(
    useCallback(() => {
      let atual = true
      const ids = chave ? chave.split(',') : []
      Promise.allSettled(ids.map((id) => carregarCuidadores(id))).then((respostas) => {
        if (!atual) return
        const novo: Record<string, Cuidadores> = {}
        respostas.forEach((r, i) => {
          if (r.status === 'fulfilled' && r.value?.titular) novo[ids[i]!] = r.value
        })
        setPorPet(novo)
      })
      return () => {
        atual = false
      }
    }, [chave]),
  )
  return porPet
}
