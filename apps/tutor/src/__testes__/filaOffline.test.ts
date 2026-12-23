import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DIARIO_VAZIO, INDICADORES, aplicarMudancas, type DadosDiario } from '../saude/diarioRegras';

process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://projeto.supabase.co';
const opcao = (chave: string) => INDICADORES.find((i) => i.chave === chave)!.opcoes[0].valor;
const HUMOR = opcao('humor');
const APETITE = opcao('apetite');
const SEM_REDE = { message: 'TypeError: Network request failed' };

const h = vi.hoisted(() => ({
  disco: new Map<string, string>(),
  /** Resposta de cada operação, na ordem em que chega ao servidor. */
  responder: (_op: { tabela: string; acao: string; dados?: unknown; filtros: [string, unknown][] }): { data?: unknown; error?: unknown } => ({}),
  feitas: [] as { tabela: string; acao: string; dados?: unknown; filtros: [string, unknown][] }[],
  conta: 'ana' as string | null,
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (c: string) => h.disco.get(c) ?? null,
    setItem: async (c: string, v: string) => void h.disco.set(c, v),
    removeItem: async (c: string) => void h.disco.delete(c),
  },
}));
vi.mock('../offline/fotoPendente', () => ({ guardarFoto: (u: string) => `guardada:${u}`, fotoGuardada: (u: string) => u, apagarFotoGuardada: vi.fn() }));
vi.mock('../widget/tarefaWidget', () => ({ atualizarWidget: async () => undefined }));
vi.mock('../lib/supabase', () => {
  const consulta = (tabela: string) => {
    const op = { tabela, acao: 'ler', dados: undefined as unknown, filtros: [] as [string, unknown][] };
    const alvo: Record<string, unknown> = {
      then: (ok: (v: unknown) => unknown, ruim: (e: unknown) => unknown) => {
        h.feitas.push(op);
        return Promise.resolve({ data: null, error: null, ...h.responder(op) }).then(ok, ruim);
      },
    };
    const q: unknown = new Proxy(alvo, {
      get: (t, nome: string) => {
        if (nome === 'then') return t.then;
        return (a: unknown, b: unknown) => {
          if (['insert', 'update', 'upsert', 'delete'].includes(nome)) Object.assign(op, { acao: nome, dados: a });
          else if (nome !== 'select') op.filtros.push([`${nome}:${String(a)}`, b]);
          return q;
        };
      },
    });
    return q;
  };
  return {
    supabase: {
      from: consulta,
      auth: { getSession: async () => ({ data: { session: h.conta ? { user: { id: h.conta } } : null }, error: null }) },
    },
  };
});

const { carregarPesos, comPesosPendentes, hojeIso, registrarPeso } = await import('../saude/peso');
const { confirmarDose, juntarDoses } = await import('../remedios/doses');
const { carregarDia, guardarDia } = await import('../saude/diario');
const { enviarPendentes } = await import('../offline/enviar');
const { itensDaFila, estadoFila, reativarRecusados, recusaDefinitiva } = await import('../offline/fila');

function entrar(conta: string) {
  h.conta = conta;
  h.disco.set('sb-projeto-auth-token', JSON.stringify({ user: { id: conta }, refresh_token: 'r', expires_at: 1 }));
}
const semRede = () => ({ error: SEM_REDE });
const escritas = () => h.feitas.filter((o) => o.acao !== 'ler');

beforeEach(() => {
  h.disco.clear();
  h.feitas.length = 0;
  h.responder = () => ({});
  entrar('ana');
});

describe('fila do que foi registrado sem internet', () => {
  it('peso: guarda sem rede, aparece na lista e vai depois, uma vez por dia', async () => {
    h.responder = semRede;
    await registrarPeso('rex', 10);
    await registrarPeso('rex', 10.5);
    expect((await carregarPesos('rex')).map((p) => [p.peso, p.pendente])).toEqual([[10.5, true]]);
    expect(estadoFila()).toEqual({ total: 1, recusados: 0 });

    h.responder = () => ({});
    h.feitas.length = 0;
    expect(await enviarPendentes()).toBe(1);
    expect(escritas().map((o) => [o.tabela, o.acao])).toEqual([['weights', 'insert'], ['pets', 'update']]);
    expect(escritas()[0].dados).toMatchObject({ peso: 10.5, medido_em: hojeIso() });
    expect(await itensDaFila()).toEqual([]);
  });

  it('erro que não é de rede aparece na hora e não entra na fila', async () => {
    h.responder = () => ({ error: { message: 'permission denied', code: '42501' } });
    await expect(registrarPeso('rex', 10)).rejects.toThrow('permission denied');
    expect(await itensDaFila()).toEqual([]);
  });

  it('dose: a primeira marcação vale e o horário real vai para o servidor', async () => {
    h.responder = semRede;
    const dose = { id: 'local-x', medication_id: 'm1', prevista_para: '2026-12-23T11:00:00.000Z' };
    await confirmarDose(dose);
    const [item] = await itensDaFila();
    await confirmarDose(dose);
    const [depois] = await itensDaFila();
    expect(depois.dados).toEqual(item.dados);

    h.responder = () => ({});
    h.feitas.length = 0;
    await enviarPendentes();
    const marcar = escritas().find((o) => o.acao === 'update')!;
    expect(marcar.dados).toEqual({ confirmada_em: (item.dados as { dadaEm: string }).dadaEm, origem: 'app' });
    // Só marca se ninguém marcou antes.
    expect(marcar.filtros).toContainEqual(['is:confirmada_em', null]);
  });

  it('sem rede ainda, nada se perde', async () => {
    h.responder = semRede;
    await registrarPeso('rex', 10);
    expect(await enviarPendentes()).toBe(0);
    expect(await itensDaFila()).toHaveLength(1);
  });

  it('o que o servidor recusa fica marcado, não trava os outros e pode ser tentado de novo', async () => {
    h.responder = semRede;
    await registrarPeso('rex', 10);
    await registrarPeso('nina', 4);
    h.responder = (o) => (o.acao === 'insert' && (o.dados as { pet_id: string }).pet_id === 'rex' ? { error: { message: 'sem acesso', code: '42501' } } : {});
    expect(await enviarPendentes()).toBe(1);
    expect(estadoFila()).toEqual({ total: 1, recusados: 1 });
    await reativarRecusados();
    h.responder = () => ({});
    expect(await enviarPendentes()).toBe(1);
  });

  it('nunca envia nem mostra o que é de outra conta', async () => {
    h.responder = semRede;
    await registrarPeso('rex', 10);
    entrar('bia');
    h.responder = () => ({});
    h.feitas.length = 0;
    expect(await itensDaFila()).toEqual([]);
    expect(await enviarPendentes()).toBe(0);
    expect(h.feitas).toEqual([]);
    entrar('ana');
    expect(await itensDaFila()).toHaveLength(1);
  });

  it('diário: ao enviar não apaga o que outra pessoa anotou no mesmo dia', async () => {
    h.responder = semRede;
    await guardarDia('rex', '2026-12-23', DIARIO_VAZIO, { ...DIARIO_VAZIO, humor: HUMOR, sintomas: ['Vômito'] });
    expect(await carregarDia('rex', '2026-12-23')).toMatchObject({ humor: HUMOR, pendente: true });

    h.responder = (o) => (o.tabela === 'diario_saude' && o.acao === 'ler' ? { data: { ...DIARIO_VAZIO, id: 'd1', pet_id: 'rex', data: '2026-12-23', apetite: APETITE, sintomas: ['Tosse'] } } : {});
    h.feitas.length = 0;
    expect(await enviarPendentes()).toBe(1);
    expect(escritas()[0].dados).toMatchObject({ humor: HUMOR, apetite: APETITE, sintomas: ['Tosse', 'Vômito'] });
  });
});

describe('juntar o que espera envio', () => {
  it('monta as doses do dia pelos horários e marca as dadas', () => {
    const p = (h2: string) => ({ medication_id: 'm1', prevista_para: `2026-12-23T${h2}:00.000Z` });
    const doServidor = [{ id: 'd1', ...p('11:00'), prevista_para: '2026-12-23T11:00:00+00:00', confirmada_em: null, pulada: false }];
    const juntas = juntarDoses(doServidor, [p('11:00'), p('23:00')], [{ medicationId: 'm1', previstaPara: '2026-12-23T11:00:00.000Z', dadaEm: 'agora' }]);
    expect(juntas.map((d) => [d.id.slice(0, 5), d.confirmada_em])).toEqual([['d1', 'agora'], ['local', null]]);
  });

  it('o peso guardado troca o do mesmo dia', () => {
    const lista = comPesosPendentes([{ id: 'a', peso: 9, medido_em: '2026-12-20' }, { id: 'b', peso: 10, medido_em: '2026-12-23' }], [{ kg: 11, dia: '2026-12-23' }]);
    expect(lista.map((r) => r.peso)).toEqual([9, 11]);
  });

  it('só leva o que mudou', () => {
    const base: DadosDiario = { ...DIARIO_VAZIO, humor: 'bem', sintomas: ['Tosse', 'Febre'] };
    const atual: DadosDiario = { ...base, agua: 'normal', sintomas: ['Tosse', 'Febre', 'Vômito'] };
    expect(aplicarMudancas(atual, base, { ...base, humor: null, sintomas: ['Tosse'] })).toEqual({ ...atual, humor: null, sintomas: ['Tosse', 'Vômito'] });
  });

  it('separa recusa de falha passageira', () => {
    expect(recusaDefinitiva({ code: 'P0001', message: 'regra' })).toBe(true);
    expect(recusaDefinitiva({ code: 'PGRST301', message: 'JWT expired' })).toBe(false);
    expect(recusaDefinitiva({ code: '', message: 'Bad gateway' })).toBe(false);
    expect(recusaDefinitiva(SEM_REDE)).toBe(false);
  });
});
