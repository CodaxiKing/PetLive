import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), upload: vi.fn(), remove: vi.fn() }));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'aleatoria' }));
vi.mock('../lib/supabase', () => ({ supabase: { rpc: m.rpc, storage: { from: m.from } } }));

const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000001`;
const foto = { uri: 'file:///foto', mimeType: 'image/jpeg' };

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  m.from.mockImplementation((bucket: string) => ({
    upload: m.upload, remove: m.remove,
    getPublicUrl: (nome: string) => ({ data: { publicUrl: `https://x.invalid/${bucket}/${nome}` } }),
  }));
  m.upload.mockResolvedValue({ error: null });
  m.remove.mockResolvedValue({ error: null });
  m.rpc.mockResolvedValue({ data: [], error: null });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ arrayBuffer: async () => new ArrayBuffer(100) }));
});
afterEach(() => vi.unstubAllGlobals());

describe('fotos dos lugares no mapa', () => {
  it('devolve a versão pequena e a grande, e não repete a consulta', async () => {
    const { consultarFotos } = await import('../mapa/fotoLugar');
    m.rpc.mockResolvedValue({ data: [{ lugar_id: id(1), caminho: 'ana/f.jpg' }], error: null });
    const esperado = { [id(1)]: { grande: 'https://x.invalid/lugares/ana/f.jpg', mini: 'https://x.invalid/lugares/ana/f-mini.jpg' } };
    expect(await consultarFotos([id(1), id(2), id(1)], 1000)).toEqual(esperado);
    expect(await consultarFotos([id(1), id(2)], 2000)).toEqual(esperado);
    expect(m.rpc).toHaveBeenCalledTimes(1);
    await consultarFotos([id(1)], 1000 + 11 * 60_000);
    expect(m.rpc).toHaveBeenCalledTimes(2);
  });
  it('ignora ids do Google e divide listas grandes em lotes de 200', async () => {
    const { consultarFotos } = await import('../mapa/fotoLugar');
    expect(await consultarFotos(['ChIJ_google', 'evento'])).toEqual({});
    expect(m.rpc).not.toHaveBeenCalled();
    await consultarFotos(Array.from({ length: 450 }, (_, i) => id(i)));
    expect(m.rpc.mock.calls.map(([, p]) => p.p_ids.length)).toEqual([200, 200, 50]);
  });
  it('falha não fica guardada como "sem foto"', async () => {
    const { consultarFotos } = await import('../mapa/fotoLugar');
    m.rpc.mockResolvedValueOnce({ data: null, error: { message: 'fora do ar' } });
    await expect(consultarFotos([id(1)])).rejects.toThrow('indisponíveis');
    await consultarFotos([id(1)]);
    expect(m.rpc).toHaveBeenCalledTimes(2);
  });
});

describe('enviar foto do lugar', () => {
  it('envia para a pasta da conta e põe na fila', async () => {
    const { enviarFotoLugar } = await import('../mapa/fotoLugar');
    await enviarFotoLugar('ana', id(1), foto);
    expect(m.from).toHaveBeenCalledWith('lugares-envios');
    expect(m.upload).toHaveBeenCalledWith('ana/aleatoria.jpg', expect.any(ArrayBuffer), { contentType: 'image/jpeg', upsert: false });
    expect(m.rpc).toHaveBeenCalledWith('enviar_foto_lugar', { p_lugar: id(1), p_caminho: 'ana/aleatoria.jpg' });
    expect(m.remove).not.toHaveBeenCalled();
  });
  it('recusado pelo servidor: apaga o arquivo e mostra o motivo', async () => {
    const { enviarFotoLugar } = await import('../mapa/fotoLugar');
    m.rpc.mockResolvedValue({ error: { message: 'Você já enviou 5 fotos hoje.' } });
    await expect(enviarFotoLugar('ana', id(1), foto)).rejects.toThrow('5 fotos hoje');
    expect(m.remove).toHaveBeenCalledWith(['ana/aleatoria.jpg']);
  });
  it('recusa formato e tamanho antes de enviar', async () => {
    const { enviarFotoLugar } = await import('../mapa/fotoLugar');
    await expect(enviarFotoLugar('ana', id(1), { ...foto, mimeType: 'image/heic' })).rejects.toThrow('JPEG');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ arrayBuffer: async () => new ArrayBuffer(5 * 1024 * 1024 + 1) }));
    await expect(enviarFotoLugar('ana', id(1), foto)).rejects.toThrow('5 MB');
    expect(m.upload).not.toHaveBeenCalled();
  });
});
