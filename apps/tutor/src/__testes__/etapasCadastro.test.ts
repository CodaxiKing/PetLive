import { beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ disco: new Map<string, string>(), rpc: vi.fn() }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async (c: string) => h.disco.get(c) ?? null, setItem: async (c: string, v: string) => void h.disco.set(c, v) },
}));
vi.mock('../lib/supabase', () => ({ supabase: { rpc: h.rpc } }));
const { etapaCadastro } = await import('../lib/etapasCadastro');
const enviadas = () => h.rpc.mock.calls.map((c) => c[1].p_etapa);

beforeEach(() => {
  h.disco.clear();
  h.rpc.mockReset().mockResolvedValue({ error: null });
});

it('conta cada etapa uma vez, só depois da anterior', async () => {
  await etapaCadastro('pet_salvo');
  expect(enviadas()).toEqual([]);
  await etapaCadastro('boas_vindas');
  await etapaCadastro('boas_vindas');
  await etapaCadastro('cadastro_iniciado');
  expect(enviadas()).toEqual(['boas_vindas', 'cadastro_iniciado']);
});

it('sem internet, leva depois o que ficou para trás', async () => {
  h.rpc.mockResolvedValueOnce({ error: { message: 'Network request failed' } });
  await etapaCadastro('boas_vindas');
  h.rpc.mockClear();
  await etapaCadastro('cadastro_iniciado');
  expect(enviadas()).toEqual(['boas_vindas', 'cadastro_iniciado']);
});

it('conta antiga e conta nova não se misturam', async () => {
  for (const e of ['boas_vindas', 'cadastro_iniciado', 'cadastro_enviado', 'conta_antiga', 'conta_pronta', 'pet_aberto'] as const) await etapaCadastro(e);
  expect(enviadas()).toEqual(['boas_vindas', 'cadastro_iniciado', 'cadastro_enviado', 'conta_antiga']);
});

it('nunca lança erro', async () => {
  h.rpc.mockRejectedValue(new Error('x'));
  await expect(etapaCadastro('boas_vindas')).resolves.toBeUndefined();
});
