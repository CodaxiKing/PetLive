/**
 * Estilos de mapa grátis, sem chave, com tiles do OpenStreetMap: o primeiro
 * é o principal e os outros entram, em ordem, quando o anterior falha
 * (servidor público fora do ar). EXPO_PUBLIC_MAPA_ESTILOS troca a lista
 * (URLs separadas por vírgula), por exemplo para um servidor próprio.
 */
const PADRAO = [
  'https://tiles.openfreemap.org/styles/liberty',
  'https://tiles.versatiles.org/assets/styles/colorful/style.json',
];

export function estilosDoAmbiente(valor: string | undefined): string[] {
  const lista = (valor ?? '').split(',').map((url) => url.trim()).filter((url) => /^https:\/\//.test(url));
  return lista.length ? lista : PADRAO;
}

export const ESTILOS_MAPA = estilosDoAmbiente(process.env.EXPO_PUBLIC_MAPA_ESTILOS);
