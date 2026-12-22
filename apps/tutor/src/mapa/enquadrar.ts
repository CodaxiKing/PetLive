type Ponto = { lat: number; lng: number };

const ZOOM_PERTO = 15;
const ZOOM_LONGE = 3;

/**
 * Centro e zoom para todos os pontos caberem num mapa pequeno (cerca de
 * 240 × 120 px úteis). Conta com tiles de 512 px, os do MapLibre; no Google
 * (256 px) sobra um pouco mais de volta.
 */
export function enquadrar(pontos: Ponto[]): { centro: Ponto; zoom: number } {
  const lats = pontos.map((p) => p.lat);
  const lngs = pontos.map((p) => p.lng);
  const [sul, norte, oeste, leste] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const centro = { lat: (sul + norte) / 2, lng: (oeste + leste) / 2 };
  const largura = leste - oeste;
  // Em Mercator, um grau de latitude ocupa mais tela longe do equador.
  const altura = (norte - sul) / Math.cos((centro.lat * Math.PI) / 180);
  const graus = Math.max(largura / 240, altura / 120);
  if (!(graus > 0)) return { centro, zoom: ZOOM_PERTO };
  const zoom = Math.log2(360 / (512 * graus));
  return { centro, zoom: Math.min(ZOOM_PERTO, Math.max(ZOOM_LONGE, Math.round(zoom * 10) / 10)) };
}
