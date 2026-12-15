import AsyncStorage from '@react-native-async-storage/async-storage'
import { lerOcultas, type SecaoRelatorio } from './relatorioVet'

/** Seções que o tutor tirou do relatório, guardadas neste aparelho por conta. */
const chave = (tutorId: string) => `petlive:relatorio-secoes:${tutorId}`

export async function carregarOcultas(tutorId: string): Promise<SecaoRelatorio[]> {
  return lerOcultas(await AsyncStorage.getItem(chave(tutorId)).catch(() => null))
}

export async function salvarOcultas(tutorId: string, ocultas: SecaoRelatorio[]): Promise<void> {
  // Se não der para guardar, a escolha ainda vale enquanto a tela está aberta.
  await AsyncStorage.setItem(chave(tutorId), JSON.stringify(ocultas)).catch(() => undefined)
}
