import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Trava dos termos do Google: lugares do Places só com o mapa do Google no build.
const { invoke, rpc, temChave } = vi.hoisted(() => ({ invoke: vi.fn(), rpc: vi.fn(), temChave: { valor: false } }));
vi.mock('../lib/supabase', () => ({ supabase: { functions: { invoke }, rpc } }));
vi.mock('../mapa/descoberta', async (original) => ({ ...await original<object>(), descobrirLugares: vi.fn().mockResolvedValue([]) }));
vi.mock('../mapa/mapaGoogle', () => ({ buildTemMapaGoogle: () => temChave.valor }));

const carregar = () => import('../mapa/lugares');

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv('EXPO_PUBLIC_LUGARES_FONTE', 'google');
  rpc.mockResolvedValue({ data: [{ id: 'osm-1', nome: 'Clínica aberta', categoria: 'clinica', lat: 0, lng: 0, aberto_24h: false }], error: null });
  invoke.mockResolvedValue({ data: { lugares: [{ id: 'g-1', nome: 'Clínica Google', categoria: 'clinica', lat: 0, lng: 0, nota: 4.5, aberto_agora: true, distancia_km: 0.2 }] }, error: null });
});

afterEach(() => vi.unstubAllEnvs());

describe('trava do mapa do Google', () => {
  it('OTA com a fonte google num binário sem a chave do mapa segue nos dados abertos', async () => {
    temChave.valor = false;
    const { buscarLugares, clinicaEmergenciaGoogle, lugarSalvoGoogle, MAPA_GOOGLE } = await carregar();
    expect(MAPA_GOOGLE).toBe(false);
    const lugares = await buscarLugares({ lat: 0, lng: 0, categoria: 'clinica' });
    expect(lugares.map((l) => l.id)).toEqual(['osm-1']);
    expect(invoke).not.toHaveBeenCalledWith('places-nearby', expect.anything());
    expect(await clinicaEmergenciaGoogle({ lat: 0, lng: 0 })).toBeNull();
    expect(await lugarSalvoGoogle('ChIJabc')).toBeNull();
    expect(invoke).not.toHaveBeenCalledWith('place-details', expect.anything());
  });

  it('com a chave do mapa no build, busca no Google', async () => {
    temChave.valor = true;
    const { buscarLugares, MAPA_GOOGLE } = await carregar();
    expect(MAPA_GOOGLE).toBe(true);
    const lugares = await buscarLugares({ lat: 0, lng: 0, categoria: 'clinica' });
    expect(lugares.map((l) => [l.id, l.fonte])).toEqual([['g-1', 'google']]);
    expect(invoke).toHaveBeenCalledWith('places-nearby', expect.anything());
  });

  it('com a fonte osm, a chave sozinha não liga o Google', async () => {
    temChave.valor = true;
    vi.stubEnv('EXPO_PUBLIC_LUGARES_FONTE', 'osm');
    const { MAPA_GOOGLE } = await carregar();
    expect(MAPA_GOOGLE).toBe(false);
  });
});
