import { File } from 'expo-file-system';

/**
 * Lê os bytes de um arquivo local (file:// ou content://) escolhido na
 * galeria, na câmera ou no seletor de documentos, para enviar ao Storage.
 *
 * Usa a leitura nativa do expo-file-system; o `fetch(uri).arrayBuffer()`
 * do React Native pode falhar ou voltar vazio com arquivos locais em
 * alguns aparelhos, e aí a foto não sobe. Ele fica só como reserva.
 */
export async function lerBytesArquivo(uri: string): Promise<ArrayBuffer> {
  try {
    const bytes = await new File(uri).arrayBuffer();
    if (bytes.byteLength) return bytes;
  } catch {
    // Segue para a leitura pelo fetch.
  }
  const resposta = await fetch(uri);
  return resposta.arrayBuffer();
}
