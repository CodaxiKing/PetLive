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
    rpc.mockResolvedValue({ data: [], error: null });
    const { buscarLugares, MAPA_GOOGLE } = await carregar();
    expect(MAPA_GOOGLE).toBe(true);
    const lugares = await buscarLugares({ lat: 0, lng: 0, categoria: 'clinica' });
    expect(lugares.map((l) => [l.id, l.fonte])).toEqual([['g-1', 'google']]);
    expect(invoke).toHaveBeenCalledWith('places-nearby', expect.anything());
  });

  it('no modo Google junta lojas, indicações e destaques do PetLive, e o repetido fica com o PetLive', async () => {
    temChave.valor = true;
    const loja = { id: '5a000000-0000-4000-8000-000000000001', nome: 'Clínica Google', categoria: 'clinica', lat: 0.0001, lng: 0, aberto_24h: false, fonte: 'osm', distancia_km: 0.01 };
    const indicada = { id: '5a000000-0000-4000-8000-000000000002', nome: 'Pet Indicado', categoria: 'clinica', lat: 0.003, lng: 0, aberto_24h: false, fonte: 'tutor', distancia_km: 0.3 };
    rpc.mockImplementation((nome: string) => Promise.resolve(nome === 'lugares_proprios_por_perto' ? { data: [loja, indicada], error: null } : { data: [], error: null }));
    const { buscarLugares } = await carregar();
    const lugares = await buscarLugares({ lat: 0, lng: 0, categoria: 'clinica', raioKm: 3 });
    // A loja do PetLive e o lugar do Google são o mesmo comércio: fica um pin, o do PetLive.
    expect(lugares.map((l) => l.id)).toEqual([loja.id, indicada.id]);
    expect(rpc).toHaveBeenCalledWith('lugares_proprios_por_perto', expect.objectContaining({ p_categoria: 'clinica', p_raio_km: 3, p_grupo: 'servicos' }));
    expect(rpc).not.toHaveBeenCalledWith('lugares_por_perto', expect.anything());
  });

  it('no modo Google, falha nos lugares do PetLive não derruba a lista do Google', async () => {
    temChave.valor = true;
    rpc.mockResolvedValue({ data: null, error: { message: 'fora do ar' } });
    const { buscarLugares, buscarPetFriendly } = await carregar();
    expect((await buscarLugares({ lat: 0, lng: 0, categoria: 'clinica' })).map((l) => l.id)).toEqual(['g-1']);
    expect((await buscarPetFriendly({ lat: 0, lng: 0 })).map((l) => l.id)).toEqual(['g-1']);
    expect(rpc).toHaveBeenCalledWith('lugares_proprios_por_perto', expect.objectContaining({ p_grupo: 'pet_friendly' }));
  });

  it('com a fonte osm, a chave sozinha não liga o Google', async () => {
    temChave.valor = true;
    vi.stubEnv('EXPO_PUBLIC_LUGARES_FONTE', 'osm');
    const { MAPA_GOOGLE } = await carregar();
    expect(MAPA_GOOGLE).toBe(false);
  });
});
