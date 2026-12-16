import { beforeEach, describe, expect, it, vi } from 'vitest';
import { converterOSM, descobrirElementos, elementosGeoapify, URL_GEOAPIFY, URLS_OVERPASS } from '../../../../supabase/functions/_shared/descoberta-osm';

const regiao = { lat: -23.55, lng: -46.63, raioKm: 5 };
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });
const feature = (raw: object, sourcename = 'openstreetmap') => ({
  properties: { lat: -23.55, lon: -46.63, datasource: { sourcename, raw } },
});
const clinica = feature({ name: 'Clínica', amenity: 'veterinary', osm_id: 10, osm_type: 'n', 'addr:street': 'Rua A', 'addr:housenumber': 41, phone: 1133334444 });
const overpass = { elements: [{ type: 'node', id: 10, lat: -23.55, lon: -46.63, tags: { name: 'Clínica', amenity: 'veterinary' } }] };

beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => undefined); });

describe('provedores da busca ao vivo', () => {
  it('converte o Geoapify para o mesmo lugar do OpenStreetMap', () => {
    const [doGeoapify] = converterOSM(elementosGeoapify({ features: [clinica] }));
    const [doOverpass] = converterOSM(overpass.elements);
    expect(doGeoapify).toMatchObject({ fonte: 'osm', fonte_id: doOverpass.fonte_id, categoria: 'clinica', endereco: 'Rua A, 41', telefone: '1133334444' });
  });
  it('ignora lugares sem id do OpenStreetMap e recusa resposta sem lista', () => {
    expect(elementosGeoapify({ features: [feature({ name: 'X' }), feature({ osm_id: 1, osm_type: 'n' }, 'outra'), {}] })).toEqual([]);
    expect(() => elementosGeoapify({ erro: 'x' })).toThrow();
  });
  it('usa o Geoapify primeiro, com a chave só no cabeçalho', async () => {
    const buscar = vi.fn(async (_url: string, _init: RequestInit) => json({ features: [clinica] }));
    await descobrirElementos(regiao, { chaveGeoapify: 'segredo', buscar });
    expect(buscar).toHaveBeenCalledTimes(2);
    for (const [url, init] of buscar.mock.calls) {
      expect(url).toBe(URL_GEOAPIFY);
      expect(init.headers).toMatchObject({ 'x-api-key': 'segredo' });
      expect(JSON.parse(init.body as string).filter).toEqual({ type: 'circle', lat: -23.55, lon: -46.63, radius: 6000 });
    }
  });
  it('mantém clínicas e petshops se só a busca pet friendly falhar', async () => {
    const buscar = vi.fn(async (_url: string, init: RequestInit) =>
      JSON.parse(init.body as string).conditions ? json({}, 500) : json({ features: [clinica] }));
    expect(await descobrirElementos(regiao, { chaveGeoapify: 'k', buscar })).toHaveLength(1);
  });
  it('cota esgotada ou página de erro com HTTP 200: passa para o próximo', async () => {
    const buscar = vi.fn(async (url: string, _init: RequestInit) => {
      if (url === URL_GEOAPIFY) return json({}, 429);
      if (url === URLS_OVERPASS[0]) return new Response('<html>runtime error</html>', { status: 200 });
      return json(overpass);
    });
    expect(await descobrirElementos(regiao, { chaveGeoapify: 'k', buscar })).toEqual(overpass.elements);
  });
  it('sem chave vai direto ao Overpass, e região vazia não é falha', async () => {
    const buscar = vi.fn(async (_url: string, _init: RequestInit) => json({ elements: [] }));
    expect(await descobrirElementos(regiao, { buscar })).toEqual([]);
    expect(buscar.mock.calls.map(([url]) => url)).toEqual([URLS_OVERPASS[0]]);
  });
  it('só falha quando todos falham, sem expor a chave', async () => {
    const buscar = vi.fn(async (_url: string, _init: RequestInit) => json({}, 503));
    const erro = await descobrirElementos(regiao, { chaveGeoapify: 'segredo', buscar }).catch((e: Error) => e);
    expect(erro).toBeInstanceOf(Error);
    expect((erro as Error).message).toContain('geoapify: HTTP 503');
    expect((erro as Error).message).not.toContain('segredo');
  });
});
