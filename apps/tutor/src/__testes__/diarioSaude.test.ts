import { describe, expect, it } from 'vitest'
import {
  DIARIO_VAZIO,
  INDICADORES,
  ORDEM_GRAFICOS,
  diarioVazio,
  diasDoPeriodo,
  diasSeguidos,
  horasParaNumero,
  isoLocal,
  limparSintomas,
  normalizarDiario,
  resumoDoDia,
  resumoSerie,
  serieIndicador,
  somarDiasIso,
  tomCoceira,
  validarDiario,
  vezesParaNumero,
  type DadosDiario,
  type RegistroDiario,
} from '../saude/diarioRegras'

const dia = (data: string, dados: Partial<DadosDiario> = {}): RegistroDiario => ({ ...DIARIO_VAZIO, ...dados, id: data, pet_id: 'pet', data })

describe('diário de saúde: datas', () => {
  it('soma dias atravessando mês, ano e fevereiro bissexto', () => {
    expect(somarDiasIso('2026-12-31', 1)).toBe('2027-01-01')
    expect(somarDiasIso('2027-03-01', -1)).toBe('2027-02-28')
    expect(somarDiasIso('2028-03-01', -1)).toBe('2028-02-29')
    expect(somarDiasIso('2026-12-14', 0)).toBe('2026-12-14')
  })
  it('lista o período do mais antigo para hoje', () => {
    expect(diasDoPeriodo('2027-01-02', 4)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
    expect(diasDoPeriodo('2026-12-14', 30)).toHaveLength(30)
  })
  it('usa a data local, não a do UTC', () => {
    // 23h30 em São Paulo já é o dia seguinte em UTC.
    expect(isoLocal(new Date(2026, 11, 14, 23, 30))).toBe('2026-12-14')
  })
})

describe('diário de saúde: validação', () => {
  it('recusa o dia vazio e aceita qualquer item sozinho', () => {
    expect(diarioVazio(DIARIO_VAZIO)).toBe(true)
    expect(validarDiario(DIARIO_VAZIO)).toContain('pelo menos um item')
    expect(validarDiario({ ...DIARIO_VAZIO, observacao: '   ' })).toContain('pelo menos um item')
    for (const d of [{ humor: 'feliz' }, { coceira: 0 }, { sintomas: ['Tosse'] }, { observacao: 'ok' }, { foto_path: 'u/diario/p/1.jpg' }, { sono_horas: 0 }, { fezes_vezes: 0 }]) {
      expect(validarDiario({ ...DIARIO_VAZIO, ...d })).toBeNull()
    }
  })
  it('recusa opções desconhecidas e números fora da faixa', () => {
    expect(validarDiario({ ...DIARIO_VAZIO, humor: 'eufórico' })).toContain('Humor')
    expect(validarDiario({ ...DIARIO_VAZIO, fezes: 'constructor' })).toContain('Fezes')
    for (const coceira of [-1, 11, 2.5]) expect(validarDiario({ ...DIARIO_VAZIO, coceira })).toContain('0 a 10')
    expect(validarDiario({ ...DIARIO_VAZIO, sono_horas: 25 })).toContain('0 a 24')
    expect(validarDiario({ ...DIARIO_VAZIO, fezes_vezes: 21 })).toContain('0 a 20')
    expect(validarDiario({ ...DIARIO_VAZIO, sintomas: ['x'.repeat(41)] })).toContain('40')
    expect(validarDiario({ ...DIARIO_VAZIO, sintomas: Array.from({ length: 13 }, (_, i) => `s${i}`) })).toContain('12')
    expect(validarDiario({ ...DIARIO_VAZIO, observacao: 'x'.repeat(501) })).toContain('500')
  })
  it('as opções do app são as mesmas aceitas pelo banco', () => {
    const banco: Record<string, string[]> = {
      humor: ['feliz', 'normal', 'triste', 'irritado'],
      apetite: ['normal', 'reduzido', 'aumentado', 'nao_comeu'],
      energia: ['baixa', 'normal', 'alta'],
      agua: ['menos', 'normal', 'mais'],
      sono: ['ruim', 'normal', 'bom'],
      fezes: ['normal', 'mole', 'diarreia', 'ressecada', 'nao_fez'],
      urina: ['normal', 'menos', 'mais', 'alterada'],
      mobilidade: ['normal', 'dificuldade'],
    }
    expect(INDICADORES.map((i) => i.chave).sort()).toEqual(Object.keys(banco).sort())
    for (const i of INDICADORES) {
      expect(i.opcoes.map((o) => o.valor).sort()).toEqual([...banco[i.chave]].sort())
      for (const o of i.opcoes) expect(o.nivel > 0 && o.nivel <= 1).toBe(true)
    }
    expect(ORDEM_GRAFICOS.map((g) => g.chave).sort()).toEqual([...Object.keys(banco), 'coceira'].sort())
  })
  it('lê horas e vezes digitadas, separando vazio de inválido', () => {
    expect(horasParaNumero('')).toBeNull()
    expect(horasParaNumero(' 7,5 ')).toBe(7.5)
    expect(horasParaNumero('24')).toBe(24)
    for (const ruim of ['25', '7,55', '-1', 'sete', '7h']) expect(horasParaNumero(ruim)).toBeUndefined()
    expect(vezesParaNumero('')).toBeNull()
    expect(vezesParaNumero('3')).toBe(3)
    for (const ruim of ['21', '1,5', '-1', 'duas']) expect(vezesParaNumero(ruim)).toBeUndefined()
  })
  it('limpa sintomas: espaços, repetidos, tamanho e quantidade', () => {
    expect(limparSintomas(['  Tosse ', 'tosse', '', '   ', 'Olho   vermelho'])).toEqual(['Tosse', 'Olho vermelho'])
    expect(limparSintomas(['x'.repeat(60)])[0]).toHaveLength(40)
    expect(limparSintomas(Array.from({ length: 20 }, (_, i) => `s${i}`))).toHaveLength(12)
    const limpo = normalizarDiario({ ...DIARIO_VAZIO, sintomas: [' Tosse ', 'TOSSE'], observacao: '  ' })
    expect(limpo.sintomas).toEqual(['Tosse'])
    expect(limpo.observacao).toBeNull()
  })
})

describe('diário de saúde: gráficos', () => {
  const registros = [
    dia('2026-12-14', { humor: 'feliz', apetite: 'reduzido', coceira: 7 }),
    dia('2026-12-13', { humor: 'triste', coceira: 0 }),
    dia('2026-12-11', { humor: 'normal', apetite: 'normal' }),
    dia('2026-12-01', { humor: 'irritado' }),
  ]
  it('monta um ponto por dia, com os dias sem registro vazios', () => {
    const serie = serieIndicador(registros, 'humor', '2026-12-14', 7)
    expect(serie.map((p) => p.data)).toEqual(diasDoPeriodo('2026-12-14', 7))
    expect(serie.map((p) => p.rotulo)).toEqual([null, null, null, 'Normal', null, 'Triste', 'Feliz'])
    expect(serie[6]).toMatchObject({ nivel: 1, tom: 'bom' })
    expect(serie[5].tom).toBe('atencao')
    // O registro de 01/12 fica fora da semana e dentro do mês.
    expect(serieIndicador(registros, 'humor', '2026-12-14', 30).filter((p) => p.nivel != null)).toHaveLength(4)
  })
  it('dia com registro mas sem o indicador conta como sem registro', () => {
    const serie = serieIndicador(registros, 'apetite', '2026-12-14', 7)
    expect(serie.filter((p) => p.nivel != null).map((p) => p.data)).toEqual(['2026-12-11', '2026-12-14'])
  })
  it('a coceira 0 aparece como barra baixa e muda de tom por faixa', () => {
    const serie = serieIndicador(registros, 'coceira', '2026-12-14', 7)
    expect(serie[5]).toMatchObject({ rotulo: '0/10', tom: 'bom' })
    expect(serie[5].nivel).toBeGreaterThan(0)
    expect(serie[6]).toMatchObject({ rotulo: '7/10', nivel: 0.7, tom: 'atencao' })
    expect([0, 3, 4, 6, 7, 10].map(tomCoceira)).toEqual(['bom', 'bom', 'neutro', 'neutro', 'atencao', 'atencao'])
  })
  it('resume a série sem interpretar', () => {
    expect(resumoSerie(serieIndicador(registros, 'humor', '2026-12-14', 7))).toEqual({ registrados: 3, foraDoHabitual: 1, texto: '3 de 7 dias · 1 fora do habitual' })
    expect(resumoSerie(serieIndicador(registros, 'sono', '2026-12-14', 7)).texto).toBe('Sem registros')
    expect(resumoSerie(serieIndicador([dia('2026-12-14', { sono: 'bom' })], 'sono', '2026-12-14', 7)).texto).toBe('1 de 7 dias')
  })
  it('resume o dia em uma linha', () => {
    expect(resumoDoDia(registros[0])).toBe('Feliz · Apetite reduzido · Coceira 7/10')
    expect(resumoDoDia({ ...DIARIO_VAZIO, sintomas: ['Tosse', 'Espirros'] })).toBe('Tosse · Espirros')
    expect(resumoDoDia({ ...DIARIO_VAZIO, observacao: 'Dormiu na sala' })).toBe('Anotação')
    expect(resumoDoDia({ ...DIARIO_VAZIO, foto_path: 'u/diario/p/1.jpg' })).toBe('Foto')
    expect(resumoDoDia({ ...DIARIO_VAZIO, sono_horas: 7.5, fezes_vezes: 2 })).toBe('Sono de 7,5 h · Fezes 2x')
    expect(resumoDoDia({ ...DIARIO_VAZIO, sono: 'bom', sono_horas: 7.5 })).toBe('Sono bom')
    expect(resumoDoDia(DIARIO_VAZIO)).toBe('')
  })
  it('conta os dias seguidos a partir de hoje ou de ontem', () => {
    expect(diasSeguidos(registros, '2026-12-14')).toBe(2)
    expect(diasSeguidos(registros, '2026-12-15')).toBe(2)
    expect(diasSeguidos(registros, '2026-12-16')).toBe(0)
    expect(diasSeguidos([], '2026-12-14')).toBe(0)
  })
})
