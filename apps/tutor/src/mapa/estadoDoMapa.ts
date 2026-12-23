export type EstadoMapa = 'erro' | 'sem_rede' | 'sem_local' | 'vazio';

type Situacao = { erro: string | null; semRede: boolean; semLocal: boolean; carregando: boolean; quantos: number };

/** Qual cartão explica por que não há lugares na tela; null quando está tudo certo. */
export function estadoDoMapa({ erro, semRede, semLocal, carregando, quantos }: Situacao): EstadoMapa | null {
  if (!carregando && erro) return 'erro';
  if (!carregando && semRede) return 'sem_rede';
  if (semLocal) return 'sem_local';
  return !carregando && quantos === 0 ? 'vazio' : null;
}
