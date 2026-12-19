// PetLive: consulta Overpass (OpenStreetMap) com servidores de reserva.
// Os servidores públicos limitam e às vezes caem; tenta em ordem até um
// responder certo. OVERPASS_URLS (vírgula) ou OVERPASS_URL trocam a lista,
// por exemplo por uma instância própria em produção.
export const SERVIDORES_PADRAO = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

export function servidoresOverpass(lista?: string | null, unico?: string | null): string[] {
  const urls = [lista, unico].flatMap((v) => (v ?? '').split(',')).map((u) => u.trim()).filter((u) => /^https:\/\//.test(u));
  return urls.length ? [...new Set(urls)] : SERVIDORES_PADRAO;
}

/** Elementos da resposta; erro só depois de todos os servidores falharem. */
export async function consultarOverpass(
  servidores: string[],
  consulta: string,
  buscar: typeof fetch = fetch,
  prazosMs: number[] = [12_000, 8_000, 8_000],
): Promise<unknown[]> {
  let ultimo = 'sem servidor';
  for (const [i, url] of servidores.entries()) {
    try {
      const resposta = await buscar(url, { method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'PetLive/1.0 (https://github.com/CodaxiKing/PetLive)' },
        body: new URLSearchParams({ data: consulta }), signal: AbortSignal.timeout(prazosMs[Math.min(i, prazosMs.length - 1)]) });
      if (!resposta.ok) { ultimo = `${url}: ${resposta.status}`; continue; }
      const dados = await resposta.json() as { remark?: string; elements?: unknown };
      // "remark" = consulta cortada por tempo/memória: resultado incompleto, tenta o próximo.
      if (dados.remark || !Array.isArray(dados.elements)) { ultimo = `${url}: incompleta`; continue; }
      return dados.elements;
    } catch (e) {
      ultimo = `${url}: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  throw new Error(`Provedor indisponível (${ultimo}).`);
}
