import { describe, expect, it, vi } from 'vitest';

import {
  anoDaRota, anoPadraoRetrospectiva, anosRetrospectiva, cartoesRetrospectiva, destaquesRetrospectiva,
  resumirRetrospectiva, type LinhasRetrospectiva,
} from '../pets/retrospectiva';

// O resumo é só conta; o servidor e o armazenamento do aparelho ficam de fora do teste.
vi.mock('../lib/supabase', () => ({ supabase: {} }));
vi.mock('../passeios/local', () => ({ repositorioPasseiosLocal: vi.fn() }));

const PET = 'pet-a';
const TUTOR = 'tutor-a';
const em = (ano: number, mes: number, dia: number, hora = 12, minuto = 0, segundo = 0) => new Date(ano, mes - 1, dia, hora, minuto, segundo).getTime();
const iso = (...partes: Parameters<typeof em>) => new Date(em(...partes)).toISOString();
const AGORA = em(2027, 3, 10);

function linhas(parte: Partial<LinhasRetrospectiva> = {}): LinhasRetrospectiva {
  return { vacinas: [], pesos: [], consultas: [], marcos: [], doses: [], passeios: [], conquistas: [], ...parte };
}

function passeio(id: string, fim: number, extra: Partial<LinhasRetrospectiva['passeios'][number]> = {}): LinhasRetrospectiva['passeios'][number] {
  return { id, tutorId: TUTOR, petId: PET, status: 'concluido', inicio: fim - 1_800_000, fim, distanciaM: 1500, duracaoMs: 1_800_000, ...extra };
}

const resumir = (parte: Partial<LinhasRetrospectiva>, ano = 2026, agora = AGORA) =>
  resumirRetrospectiva(linhas(parte), ano, { petId: PET, tutorId: TUTOR, agora });

describe('ano padrão da retrospectiva', () => {
  it('em janeiro mostra o ano anterior; no resto do ano, o atual', () => {
    expect(anoPadraoRetrospectiva(em(2027, 1, 1, 0, 0, 0))).toBe(2026);
    expect(anoPadraoRetrospectiva(em(2027, 1, 31, 23, 59, 59))).toBe(2026);
    expect(anoPadraoRetrospectiva(em(2027, 2, 1, 0, 0, 0))).toBe(2027);
    expect(anoPadraoRetrospectiva(em(2026, 12, 31, 23, 59, 59))).toBe(2026);
  });

  it('oferece do ano atual até o início do pet, no máximo cinco anos', () => {
    expect(anosRetrospectiva({ nascimento: '2025-06-01', criado_em: '2026-03-01T10:00:00Z' }, AGORA)).toEqual([2027, 2026, 2025]);
    expect(anosRetrospectiva({ nascimento: '2015-06-01', criado_em: '2026-03-01T10:00:00Z' }, AGORA)).toEqual([2027, 2026, 2025, 2024, 2023]);
    expect(anosRetrospectiva({}, AGORA)).toEqual([2027]);
  });

  it('aceita o ano da rota só quando é um dos oferecidos', () => {
    const anos = [2027, 2026, 2025];
    expect(anoDaRota('2025', anos, AGORA)).toBe(2025);
    expect(anoDaRota('1999', anos, AGORA)).toBe(2027);
    expect(anoDaRota(undefined, anos, em(2027, 1, 15))).toBe(2026);
    // Pet que chegou em janeiro: o ano anterior não existe para ele.
    expect(anoDaRota(undefined, [2027], em(2027, 1, 15))).toBe(2027);
  });
});

describe('resumo do ano do pet', () => {
  it('conta datas civis só dentro do ano, nos dois limites', () => {
    const r = resumir({
      vacinas: [{ aplicada_em: '2025-12-31' }, { aplicada_em: '2026-01-01' }, { aplicada_em: '2026-12-31' }, { aplicada_em: '2027-01-01' }],
      consultas: [{ realizada_em: '2026-01-01' }, { realizada_em: '2027-01-01' }, { realizada_em: 'sem data' }],
      marcos: [
        { id: 'antes', data: '2025-12-31', foto_path: 'a/antes.jpg' },
        { id: 'b', data: '2026-12-31', foto_path: 'a/b.jpg' },
        { id: 'a', data: '2026-01-01', foto_path: 'a/a.jpg' },
        { id: 'c', data: '2026-06-10', foto_path: null },
        { id: 'd', data: '2026-07-10', foto_path: 'a/a.jpg' },
      ],
    });
    expect(r.vacinas).toBe(2);
    expect(r.consultas).toBe(1);
    expect(r.marcos).toBe(4);
    expect(r.fotos).toEqual(['a/a.jpg', 'a/b.jpg']);
    expect(r.vazio).toBe(false);
  });

  it('conta instantes pelo ano no horário do aparelho, nos dois limites', () => {
    const r = resumir({
      doses: [
        { confirmada_em: iso(2025, 12, 31, 23, 59, 59) },
        { confirmada_em: iso(2026, 1, 1, 0, 0, 0) },
        { confirmada_em: iso(2026, 12, 31, 23, 59, 59) },
        { confirmada_em: iso(2027, 1, 1, 0, 0, 0) },
        { confirmada_em: null },
      ],
      passeios: [
        passeio('antes', em(2025, 12, 31, 23, 59, 59)),
        passeio('primeiro', em(2026, 1, 1, 0, 0, 0)),
        passeio('ultimo', em(2026, 12, 31, 23, 59, 59), { distanciaM: 500, duracaoMs: 600_000 }),
        passeio('depois', em(2027, 1, 1, 0, 0, 0)),
      ],
      conquistas: new Map([
        ['primeiro_passeio', iso(2026, 12, 31, 23, 59, 59)],
        ['primeira_vacina', iso(2026, 1, 1, 0, 0, 0)],
        ['um_ano', iso(2027, 1, 1, 0, 0, 0)],
      ]),
    });
    expect(r.doses).toBe(2);
    expect(r.passeios).toEqual({ quantidade: 2, distanciaM: 2000, duracaoMs: 2_400_000 });
    expect(r.conquistas).toEqual(['primeira_vacina', 'primeiro_passeio']);
  });

  it('só conta passeios concluídos deste pet e desta conta, sem repetir', () => {
    const fim = em(2026, 5, 10);
    const r = resumir({
      passeios: [
        passeio('a', fim),
        passeio('a', fim),
        passeio('outro-pet', fim, { petId: 'pet-b' }),
        passeio('outra-conta', fim, { tutorId: 'tutor-b' }),
        passeio('aberto', fim, { status: 'pausado', fim: null }),
      ],
    });
    expect(r.passeios.quantidade).toBe(1);
  });

  it('deixa de fora o que ainda não aconteceu (consulta agendada)', () => {
    const agora = em(2026, 6, 15);
    const r = resumir({
      consultas: [{ realizada_em: '2026-06-15' }, { realizada_em: '2026-06-16' }],
      passeios: [passeio('futuro', em(2026, 6, 16))],
    }, 2026, agora);
    expect(r.consultas).toBe(1);
    expect(r.passeios.quantidade).toBe(0);
  });

  it('compara a primeira e a última pesagem do ano', () => {
    const r = resumir({
      pesos: [
        { peso: 9, medido_em: '2025-12-20' },
        { peso: '12.40', medido_em: '2026-11-05' },
        { peso: 10.5, medido_em: '2026-02-01' },
        { peso: 11, medido_em: '2026-06-01' },
        { peso: 20, medido_em: '2027-01-02' },
      ],
    });
    expect(r.pesagens).toBe(3);
    expect(r.peso).toEqual({ inicio: 10.5, fim: 12.4, delta: 1.9 });
    expect(cartoesRetrospectiva(r).find((c) => c.chave === 'peso')).toEqual({
      chave: 'peso', valor: '10,5 → 12,4 kg', rotulo: '+1,9 kg entre a primeira e a última pesagem',
    });

    const queda = resumir({ pesos: [{ peso: 12, medido_em: '2026-01-01' }, { peso: 11.2, medido_em: '2026-12-31' }] });
    expect(queda.peso?.delta).toBe(-0.8);
    const estavel = resumir({ pesos: [{ peso: 12, medido_em: '2026-01-01' }, { peso: 12, medido_em: '2026-12-31' }] });
    expect(cartoesRetrospectiva(estavel).find((c) => c.chave === 'peso')?.rotulo).toBe('peso estável ao longo do ano');
  });

  it('com uma pesagem só não inventa variação', () => {
    const r = resumir({ pesos: [{ peso: 10, medido_em: '2026-03-01' }] });
    expect(r.peso).toBeNull();
    expect(r.pesagens).toBe(1);
    expect(r.vazio).toBe(false);
    expect(cartoesRetrospectiva(r)).toEqual([{ chave: 'peso', valor: '1', rotulo: 'pesagem registrada' }]);
  });

  it('ano sem registros é vazio, sem cartões nem destaques', () => {
    const r = resumir({
      vacinas: [{ aplicada_em: '2025-05-01' }],
      pesos: [{ peso: 10, medido_em: '2025-05-01' }],
      passeios: [passeio('antigo', em(2025, 5, 1))],
      conquistas: new Map([['primeira_vacina', iso(2025, 5, 1)]]),
    });
    expect(r.vazio).toBe(true);
    expect(r.passeios).toEqual({ quantidade: 0, distanciaM: 0, duracaoMs: 0 });
    expect(cartoesRetrospectiva(r)).toEqual([]);
    expect(destaquesRetrospectiva(r)).toEqual([]);
    expect(resumir({}).vazio).toBe(true);
  });

  it('recusa ano inválido', () => {
    expect(() => resumir({}, NaN)).toThrow('ano');
  });
});

describe('cartões e imagem da retrospectiva', () => {
  const cheio = resumir({
    vacinas: [{ aplicada_em: '2026-03-01' }, { aplicada_em: '2026-09-01' }],
    consultas: [{ realizada_em: '2026-04-01' }],
    doses: [{ confirmada_em: iso(2026, 4, 2) }],
    pesos: [{ peso: 10, medido_em: '2026-01-10' }, { peso: 11, medido_em: '2026-10-10' }],
    marcos: [{ id: 'm', data: '2026-05-05', foto_path: null }],
    passeios: [passeio('a', em(2026, 5, 1)), passeio('b', em(2026, 5, 2))],
    conquistas: new Map([['primeiro_passeio', iso(2026, 5, 1)]]),
  });

  it('mostra só o que aconteceu, com singular e plural', () => {
    const cartoes = cartoesRetrospectiva(cheio);
    expect(cartoes.map((c) => c.chave)).toEqual(['passeios', 'distancia', 'tempo', 'marcos', 'vacinas', 'consultas', 'doses', 'peso', 'conquistas']);
    expect(cartoes.find((c) => c.chave === 'passeios')).toEqual({ chave: 'passeios', valor: '2', rotulo: 'passeios com GPS' });
    expect(cartoes.find((c) => c.chave === 'distancia')?.valor).toBe('3,0 km');
    expect(cartoes.find((c) => c.chave === 'tempo')?.valor).toBe('1 h 0 min');
    expect(cartoes.find((c) => c.chave === 'consultas')?.rotulo).toBe('consulta no veterinário');
    expect(cartoesRetrospectiva(resumir({ vacinas: [{ aplicada_em: '2026-03-01' }] }))).toEqual([{ chave: 'vacinas', valor: '1', rotulo: 'vacina aplicada' }]);
  });

  it('a imagem leva até quatro destaques e nenhum dado de saúde em detalhe', () => {
    const destaques = destaquesRetrospectiva(cheio);
    expect(destaques.map((d) => d.chave)).toEqual(['passeios', 'distancia', 'marcos', 'cuidados']);
    // 2 vacinas + 1 consulta + 1 dose + 2 pesagens, somados.
    expect(destaques[3]).toEqual({ chave: 'cuidados', valor: '6', rotulo: 'cuidados registrados' });
    const texto = JSON.stringify(destaquesRetrospectiva(cheio, 10));
    for (const proibido of ['kg', 'vacina', 'consulta', 'dose', 'remédio', 'pesagem']) expect(texto).not.toContain(proibido);
    expect(destaquesRetrospectiva(resumir({ consultas: [{ realizada_em: '2026-04-01' }] }))).toEqual([{ chave: 'cuidados', valor: '1', rotulo: 'cuidado registrado' }]);
  });
});
