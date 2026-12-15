import AsyncStorage from '@react-native-async-storage/async-storage'
import Constants from 'expo-constants'
import * as Linking from 'expo-linking'
import * as StoreReview from 'expo-store-review'
import { Platform } from 'react-native'
import { isoLocal } from '../saude/diarioRegras'
import { aposPedir, contarMomento, devePedir, enderecoDaLoja, lerEstado, type EstadoAvaliacao } from './regras'

const CHAVE = 'petlive:avaliacao-loja'

/** Espera a tela assentar antes de abrir a janela da loja. */
const ESPERA_MS = 1200

async function ler(): Promise<EstadoAvaliacao> {
  return lerEstado(await AsyncStorage.getItem(CHAVE))
}

const gravar = (estado: EstadoAvaliacao) => AsyncStorage.setItem(CHAVE, JSON.stringify(estado))

/**
 * Chame depois de algo que deu certo para o tutor (cuidado concluído, dia
 * registrado no diário). Conta o momento e, quando as regras permitem, abre
 * a janela de avaliação da própria loja, dentro do app.
 *
 * A loja decide se a janela aparece de fato e não informa se a pessoa
 * avaliou. Nunca lança erro: avaliação não pode atrapalhar o uso.
 */
export function registrarMomentoPositivo(): void {
  if (Platform.OS === 'web') return
  ;(async () => {
    const hoje = isoLocal(new Date())
    const estado = contarMomento(await ler(), hoje)
    if (!devePedir(estado, hoje) || !(await StoreReview.isAvailableAsync()) || !(await StoreReview.hasAction())) {
      await gravar(estado)
      return
    }
    await gravar(aposPedir(estado, hoje))
    setTimeout(() => {
      StoreReview.requestReview().catch(() => undefined)
    }, ESPERA_MS)
  })().catch(() => undefined)
}

/** Dá para avaliar por aqui? (esconde o item do Perfil quando não dá) */
export const podeAvaliarNaLoja = Platform.OS === 'ios' || Platform.OS === 'android'

/**
 * Item "Avaliar o PetLive" do Perfil: abre a página do app na loja. Devolve
 * false quando não há para onde levar (app ainda não publicado na App Store).
 */
export async function abrirAvaliacaoNaLoja(): Promise<boolean> {
  const url = enderecoDaLoja(Platform.OS, StoreReview.storeUrl(), Constants.expoConfig?.android?.package ?? null)
  if (url) {
    await Linking.openURL(url)
    await gravar({ ...(await ler()), abriuLoja: true })
    return true
  }
  // Sem endereço cadastrado: tenta a janela da própria loja.
  if ((await StoreReview.isAvailableAsync()) && (await StoreReview.hasAction())) {
    await StoreReview.requestReview()
    return true
  }
  return false
}
