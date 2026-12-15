import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  destaquesDoDia,
  diasDoPeriodo,
  INDICADORES,
  proximoLembreteDiario,
  resumoDoIndicador,
  rotuloDia,
  salvarDia,
  somarDias,
  validarDia,
  valoresMarcados,
  type RegistroDiario,
  type SintomaForm,
} from '../saude/diario';

const m = vi.hoisted(() => ({ rpc: vi.fn(), upload: vi.fn(), remove: vi.fn() }));
vi.mock('../lib/supabase', () => ({
  supabase: { rpc: m.rpc, storage: { from: () => ({ upload: m.upload, remove: m.remove }) } },
}));

const registro = (data: string, valores: Partial<RegistroDiario> = {}): RegistroDiario => ({
  id: data, pet_id: 'p', data, humor: null, apetite: null, energia: null, agua: null, sono: null, fezes: null, urina: null,
  coceira: null, mobilidade: null, anotacao: null, criado_por: null, atualizado_por: null, sintomas: [], ...valores,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.upload.mockResolvedValue({ error: null });
  m.remove.mockResolvedValue({ error: null });
  vi.stubGlobal('fetch', vi.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(4) })));
});

describe('datas do diário', () => {
  it('soma dias atravessando mês e ano', () => {
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(somarDias('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('lista o período do mais antigo ao mais novo, terminando hoje', () => {
    expect(diasDoPeriodo('2026-12-14', 7)).toEqual(['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14']);
    expect(diasDoPeriodo('2026-12-14', 30)).toHaveLength(30);
  });
  it('chama hoje e ontem pelo nome', () => {
    expect(rotuloDia('2026-12-14', '2026-12-14')).toBe('Hoje');
    expect(rotuloDia('2026-12-13', '2026-12-14')).toBe('Ontem');
    expect(rotuloDia('2026-12-11', '2026-12-14')).toBe('sex., 11/12');
  });
});

describe('opções e resumo', () => {
  it('cada indicador tem opções únicas e uma dentro do esperado', () => {
    for (const i of INDICADORES) {
      expect(new Set(i.opcoes.map((o) => o.valor)).size).toBe(i.opcoes.length);
      expect(i.opcoes.some((o) => o.nivel === 0)).toBe(true);
    }
  });
  it('destaca só o que saiu do esperado, o mais sério primeiro', () => {
    const r = registro('2026-12-14', { humor: 'alegre', apetite: 'pouco', urina: 'com_sangue' });
    expect(destaquesDoDia(r)).toEqual([
      { rotulo: 'Urina: com sangue', nivel: 2 },
      { rotulo: 'Apetite: comeu pouco', nivel: 1 },
    ]);
    expect(destaquesDoDia(registro('2026-12-14', { humor: 'normal' }))).toEqual([]);
  });
  it('monta a série do período com os dias sem registro', () => {
    const dias = diasDoPeriodo('2026-12-14', 7);
    const resumo = resumoDoIndicador(
      [registro('2026-12-14', { apetite: 'pouco' }), registro('2026-12-13', { apetite: 'normal' }), registro('2026-12-12', { apetite: 'normal' }), registro('2026-12-10', { humor: 'normal' })],
      'apetite',
      dias,
    );
    expect(resumo.dias.map((d) => d.opcao?.valor ?? null)).toEqual([null, null, null, null, 'normal', 'normal', 'pouco']);
    expect(resumo.registrados).toBe(3);
    expect(resumo.contagem.map((c) => [c.opcao.valor, c.vezes])).toEqual([['normal', 2], ['pouco', 1]]);
    expect(resumo.descricao).toBe('3 de 7 dias: 2 comeu normal, 1 comeu pouco');
    expect(resumoDoIndicador([], 'sono', dias).descricao).toBe('Sem registros no período');
  });
});

describe('validação do dia', () => {
  const sintoma = (nome: string): SintomaForm => ({ chave: nome || 'x', nome, anotacao: '', foto_path: null });
  it('pede pelo menos um item', () => {
    expect(validarDia({}, '  ', [])).toMatch(/pelo menos um item/);
    expect(validarDia({ humor: null }, '', [])).toMatch(/pelo menos um item/);
    expect(validarDia({ humor: 'normal' }, '', [])).toBeNull();
    expect(validarDia({}, 'Dormiu fora da caminha', [])).toBeNull();
    expect(validarDia({}, '', [sintoma('Tosse')])).toBeNull();
  });
  it('não aceita sintoma sem nome nem mais que o limite', () => {
    expect(validarDia({ humor: 'normal' }, '', [sintoma(' ')])).toMatch(/nome/);
    expect(validarDia({}, '', Array.from({ length: 11 }, (_, i) => sintoma(`s${i}`)))).toMatch(/até 10/);
  });
  it('envia só o que foi marcado', () => {
    expect(valoresMarcados({ humor: 'normal', apetite: null, agua: '' })).toEqual({ humor: 'normal' });
  });
});

describe('salvar o dia', () => {
  it('envia a foto nova para a pasta de quem registra e apaga as que saíram', async () => {
    m.rpc.mockResolvedValue({ data: { id: 'r1', alertas: [{ indicador: 'apetite', titulo: 'Apetite reduzido', texto: 't', dias: 2, urgente: false }], fotos_removidas: ['u1/diario/velha.jpg', 'u2/diario/de-outra-pessoa.jpg'] }, error: null });
    const r = await salvarDia('u1', 'p1', '2026-12-14', { apetite: 'pouco', humor: null }, ' Comeu metade ', [
      { chave: 'a', id: 's1', nome: ' Tosse ', anotacao: '', foto_path: 'u1/diario/antiga.jpg' },
      { chave: 'b', nome: 'Ferida', anotacao: ' na pata ', foto_path: null, fotoNova: { uri: 'file://foto.png', mimeType: 'image/png' } },
    ]);
    expect(r.alertas).toHaveLength(1);
    const [caminho] = m.upload.mock.calls[0];
    expect(caminho).toMatch(/^u1\/diario\/.+\.png$/);
    expect(m.rpc).toHaveBeenCalledWith('diario_salvar', {
      p_pet: 'p1',
      p_data: '2026-12-14',
      p_valores: { apetite: 'pouco' },
      p_anotacao: 'Comeu metade',
      p_sintomas: [
        { id: 's1', nome: 'Tosse', anotacao: null, foto_path: 'u1/diario/antiga.jpg' },
        { id: null, nome: 'Ferida', anotacao: 'na pata', foto_path: caminho },
      ],
    });
    // Só a foto da própria pasta é apagada; a de outra pessoa da guarda fica.
    expect(m.remove).toHaveBeenCalledWith(['u1/diario/velha.jpg']);
  });
  it('se o banco recusar, a foto recém-enviada não fica solta', async () => {
    m.rpc.mockResolvedValue({ data: null, error: { message: 'Sem acesso a este pet.' } });
    await expect(
      salvarDia('u1', 'p1', '2026-12-14', { humor: 'normal' }, '', [{ chave: 'b', nome: 'Ferida', anotacao: '', foto_path: null, fotoNova: { uri: 'file://f.jpg' } }]),
    ).rejects.toThrow('Sem acesso a este pet.');
    expect(m.remove).toHaveBeenCalledWith([m.upload.mock.calls[0][0]]);
  });
});

describe('lembrete diário', () => {
  it('avisa hoje se ainda dá tempo e o diário não foi feito; senão amanhã', () => {
    expect(proximoLembreteDiario(new Date(2026, 11, 14, 10, 0))).toBe('2026-12-14T20:00:00');
    expect(proximoLembreteDiario(new Date(2026, 11, 14, 21, 0))).toBe('2026-12-15T20:00:00');
    expect(proximoLembreteDiario(new Date(2026, 11, 14, 10, 0), true)).toBe('2026-12-15T20:00:00');
    expect(proximoLembreteDiario(new Date(2026, 11, 31, 22, 0))).toBe('2027-01-01T20:00:00');
  });
});
