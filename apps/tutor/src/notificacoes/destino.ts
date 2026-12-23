import { SITE } from '../lib/site';

/** Notificações só navegam para caminhos internos, nunca URLs externas. */
export function destinoNotificacao(dados: Record<string, unknown>): string | null {
  const url = dados.url;
  if (typeof url !== 'string' || url.length > 500 ||
      !/^\/[a-zA-Z0-9_/-]+$/.test(url) || url.startsWith('//') || url.includes('//')) return null;
  return url;
}

/**
 * Avisos da loja (pedido, emergência, estoque) chegam no celular de quem é da
 * equipe, mas a resposta é dada no painel do site. Devolve o endereço do
 * painel, ou null quando o aviso é de uma tela do app.
 */
export function painelDaLoja(caminho: string): string | null {
  const area = /^\/loja-painel(?:\/([a-z]+))?(?:\/|$)/.exec(caminho);
  if (!area) return null;
  const paginas: Record<string, string> = { pedido: '/solicitacoes', emergencia: '/emergencias', produto: '/catalogo' };
  return `${SITE}/lojista${paginas[area[1] ?? ''] ?? ''}`;
}
