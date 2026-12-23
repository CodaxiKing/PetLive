import { Directory, File, Paths } from 'expo-file-system';

const pasta = () => new Directory(Paths.document, 'fotos-pendentes');

/** Copia a foto escolhida para a pasta do app: a original fica num cache que o sistema pode limpar. */
export function guardarFoto(uri: string): string {
  if (uri.startsWith(pasta().uri)) return uri;
  pasta().create({ intermediates: true, idempotent: true });
  const extensao = /\.(png|webp|jpe?g)$/i.exec(uri)?.[0].toLowerCase() ?? '.jpg';
  const destino = new File(pasta(), `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${extensao}`);
  new File(uri).copy(destino);
  return destino.uri;
}

/** Endereço atual da cópia: no iPhone a pasta do app muda a cada atualização. Null se o arquivo sumiu. */
export function fotoGuardada(uri: string): string | null {
  const arquivo = new File(pasta(), uri.split('/').pop() ?? '');
  return arquivo.exists ? arquivo.uri : null;
}

/** Apaga a cópia de uma foto que já foi enviada ou descartada. */
export function apagarFotoGuardada(uri?: string | null): void {
  try {
    const atual = uri ? fotoGuardada(uri) : null;
    if (atual) new File(atual).delete();
  } catch {
    // Sobra só um arquivo na pasta do app.
  }
}
