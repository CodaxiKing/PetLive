import { describe, expect, it } from 'vitest';
import { buscarCidades, CIDADES } from '../clima/cidades';
import { cartaoClima } from '../clima/textos';
import { converterMet, decidirAvisos, fraseDoPasseio, juntar, motivos, nivel, resumir, type Contexto, type Hora, type PetClima } from '../../../../supabase/functions/_shared/clima';

const FUSO = 'America/Sao_Paulo';
const as = (hora: number, min = 0) => Date.parse(`2027-01-10T${String(hora).padStart(2, '0')}:${String(min).padStart(2, '0')}:00-03:00`);
/** Um dia e meio de horas com a temperatura dada por hora do dia. */
const dia = (t: (hora: number) => number, extra: (hora: number) => Partial<Hora> = () => ({})): Hora[] =>
  Array.from({ length: 40 }, (_, i) => ({ h: new Date(as(0) + i * 3600_000).toISOString(), t: t(i % 24), s: null, c: 0, r: false, ...extra(i) }));
const quente = dia((h) => (h <= 8 || h >= 20 ? 25 : h <= 10 || h >= 18 ? 29 : 34));
const nina: PetClima = { id: 'n', nome: 'Nina', especie: 'cao', raca: 'Samoieda', sexo: 'femea', idoso: false, avisar: true };
const tom: PetClima = { id: 't', nome: 'Tom', especie: 'cao', raca: 'SRD', sexo: 'macho', idoso: false, avisar: true };
const ctx = (mudanca: Partial<Contexto> = {}): Contexto => ({
  tutor_id: 'a', celula: 'x', lat: 0, lng: 0, nome: 'Rio', origem: 'celular', fuso: FUSO, calor: true, extremo: true, chuva: true, frio: true,
  hora_manha: 7, silencio: false, calmo: false, enviados: [], pets: [tom], ...mudanca,
});

describe('previsão', () => {
  const item = (time: string, t: unknown, simbolo = 'clearsky_day') => ({
    time, data: { instant: { details: { air_temperature: t, apparent_air_temperature: 40 } }, next_1_hours: { summary: { symbol_code: simbolo }, details: { precipitation_amount: 1.2 } } },
  });
  it('lê as horas e ignora blocos de 6 horas e valores quebrados', () => {
    const horas = converterMet({ properties: { timeseries: [item('2027-01-10T10:00:00Z', 30, 'rainandthunder'), item('x', 30), item('2027-01-10T11:00:00Z', null), { time: '2027-01-10T12:00:00Z', data: { instant: { details: { air_temperature: 20 } } } }] } });
    expect(horas).toEqual([{ h: '2027-01-10T10:00:00.000Z', t: 30, s: 40, c: 1.2, r: true }]);
    expect(() => converterMet({})).toThrow();
    expect(() => converterMet({ properties: { timeseries: [] } })).toThrow();
  });
  it('mantém as horas de hoje que já passaram', () => {
    expect(juntar(quente.slice(0, 10), quente.slice(8, 12)).map((x) => x.h)).toEqual(quente.slice(0, 12).map((x) => x.h));
  });
});

describe('risco para o pet', () => {
  it('conhece quem sente mais o calor', () => {
    expect(motivos({ raca: 'Buldogue Francês', idoso: true })).toEqual(['sênior', 'focinho curto']);
    expect(motivos({ raca: 'Bulldog', idoso: false })).toEqual(['focinho curto']);
    expect(motivos({ raca: 'Shih-tzu', idoso: false })).toEqual(['focinho curto']);
    expect(motivos({ raca: 'Pastor Alemão', idoso: false })).toEqual(['pelo grosso']);
    expect(motivos({ raca: null, idoso: false })).toEqual([]);
    expect(motivos({ raca: 'Samoieda', idoso: false }, 'frio')).toEqual([]);
  });
  it('sobe com a temperatura, a sensação e a sensibilidade', () => {
    expect([27.9, 28, 32, 37].map((t) => nivel(t, null))).toEqual(['bom', 'atencao', 'evite', 'extremo']);
    expect([30, 35].map((t) => nivel(t, null, true))).toEqual(['evite', 'extremo']);
    expect(nivel(30, 39)).toBe('evite');
  });
});

describe('resumo', () => {
  it('mostra os horários frescos em volta do calor', () => {
    const r = resumir(quente, FUSO, [tom], as(9))!;
    expect(r).toMatchObject({ situacao: 'calor', dia: 'hoje', maxima: { t: 34, hora: 11 }, passeio: { ate: 8, depois: 18 } });
    expect(r.horas.map((x) => x.hora)).toEqual(Array.from({ length: 18 }, (_, i) => i + 5));
    expect(fraseDoPasseio(r.passeio)).toBe('Passeie até as 8h ou depois das 18h.');
  });
  it('depois que refresca, só pede calma; tarde da noite mostra amanhã', () => {
    expect(resumir(quente, FUSO, [tom], as(18))).toMatchObject({ situacao: 'atencao', dia: 'hoje' });
    expect(resumir(quente, FUSO, [tom], as(20, 30))?.dia).toBe('amanha');
  });
  it('não sugere uma hora que já passou', () => {
    expect(resumir(quente, FUSO, [tom], as(12))?.frase).toBe('Passeie depois das 18h.');
    expect(resumir(quente, FUSO, [{ ...tom, especie: 'gato' }], as(12))?.frase).toBe('Deixe água fresca e um lugar ventilado.');
  });
  it('sem nenhuma hora fresca, indica a menos quente', () => {
    const r = resumir(dia((h) => (h === 6 ? 28 : 33)), FUSO, [tom], as(5))!;
    expect(fraseDoPasseio(r.passeio)).toBe('Prefira sair perto das 6h, a hora mais fresca.');
  });
  it('sem previsão para agora, não inventa', () => {
    expect(resumir(quente, FUSO, [tom], as(0) + 50 * 3600_000)).toBeNull();
  });
});

describe('avisos', () => {
  const tipos = (c: Contexto, horas: Hora[], agora: number) => decidirAvisos(c, horas, agora).map((a) => a.tipo);
  it('calor sai de manhã, na hora escolhida', () => {
    expect(tipos(ctx(), quente, as(6, 43))).toEqual([]);
    expect(tipos(ctx(), quente, as(7, 13))).toEqual(['calor']);
    expect(tipos(ctx({ hora_manha: 8 }), quente, as(7, 43))).toEqual([]);
    expect(tipos(ctx(), quente, as(13, 13))).toEqual([]);
    expect(decidirAvisos(ctx(), quente, as(7, 13))[0]).toEqual({ tipo: 'calor', titulo: 'Calor forte hoje: até 34 °C', corpo: 'O asfalto pode queimar as patas. Passeie até as 8h ou depois das 18h.' });
  });
  it('respeita o que está desligado, já enviado, o Não perturbe e os pets', () => {
    for (const m of [{ calor: false }, { enviados: ['calor' as const] }, { silencio: true }, { pets: [{ ...tom, avisar: false }] }, { pets: [] }]) {
      expect(tipos(ctx(m), quente, as(7, 13))).toEqual([]);
    }
  });
  it('avisa mais cedo o pet sensível', () => {
    const morno = dia((h) => (h > 10 && h < 16 ? 31 : 24));
    expect(tipos(ctx(), morno, as(8))).toEqual([]);
    expect(tipos(ctx({ pets: [nina] }), morno, as(8))).toEqual(['calor']);
  });
  it('calor extremo sai na hora e não repete o aviso da manhã', () => {
    const forno = dia(() => 38);
    expect(tipos(ctx(), forno, as(9))).toEqual(['extremo']);
    expect(decidirAvisos(ctx({ pets: [nina] }), forno, as(14))[0].corpo).toContain('Deixe a Nina na sombra');
  });
  it('só gatos: não fala de passeio', () => {
    const corpo = decidirAvisos(ctx({ pets: [{ ...tom, especie: 'gato' }] }), quente, as(8))[0].corpo;
    expect(corpo).not.toMatch(/passeie|asfalto/i);
  });
  it('trovoada nas próximas 2 horas', () => {
    const horas = dia(() => 24, (h) => ({ r: h === 16 }));
    expect(tipos(ctx(), horas, as(13, 30))).toEqual([]);
    expect(decidirAvisos(ctx(), horas, as(14, 50))[0].titulo).toBe('Chuva forte em cerca de 1 hora');
    expect(decidirAvisos(ctx(), horas, as(16, 20))[0].titulo).toBe('Chuva forte agora');
  });
  it('frio só no fim da tarde, e espera na noite do modo calmo', () => {
    const frio = dia((h) => (h < 8 ? 9 : 18));
    expect(tipos(ctx(), frio, as(15))).toEqual([]);
    expect(tipos(ctx(), frio, as(17, 13))).toEqual(['frio']);
    expect(tipos(ctx({ calmo: true }), frio, as(18, 13))).toEqual([]);
  });
});

describe('app', () => {
  it('acha a capital sem acento', () => {
    expect(buscarCidades('sao').map((c) => c.uf)).toEqual(['MA', 'SP']);
    expect(CIDADES).toHaveLength(27);
    expect(buscarCidades('xyz')).toEqual([]);
  });
  it('o Início só mostra o clima quando há algo a fazer', () => {
    const r = resumir(quente, FUSO, [tom], as(9))!;
    expect(cartaoClima(r)).toEqual({ titulo: 'Calor forte hoje: 34 °C', sub: 'Passeie depois das 18h.' });
    expect(cartaoClima({ ...r, situacao: 'bom' })).toBeNull();
    expect(cartaoClima({ ...r, situacao: 'atencao' })).toBeNull();
    expect(cartaoClima({ ...r, situacao: 'chuva', chuvaEm: 60 })?.sub).toContain('Em 1 hora');
  });
});
