import { describe, expect, it } from 'vitest'
import { ARTIGOS_EMBUTIDOS } from '../academy/artigos'
import { COMANDOS, estadoDoComando, maisFrequentes, precisaDeAjuda } from '../comportamento/regras'
import { GUIA_ESCORE, limitacoesDoPet, minutosPorDia, resumoDoDia, tendenciaEscore, validarMeta } from '../fitness/regras'
import { JORNADAS, jornadaSugerida, jornadasDoPet, progresso, situacaoDasEtapas, somarDias } from '../jornadas/jornadas'
import { DIARIO_VAZIO, normalizarDiario, validarDiario } from '../saude/diarioRegras'

describe('jornadas', () => {
  it('etapas com ids únicos e artigos que existem', () => {
    const artigos = new Set(ARTIGOS_EMBUTIDOS.map((a) => a.id))
    for (const j of JORNADAS) {
      expect(new Set(j.etapas.map((e) => e.id)).size).toBe(j.etapas.length)
      for (const e of j.etapas) if (e.artigo) expect(artigos.has(e.artigo)).toBe(true)
    }
  })
  it('gestação só para fêmea não castrada', () => {
    expect(jornadasDoPet({ especie: 'cao', sexo: 'macho', castrado: false }).some((j) => j.tipo === 'gestante')).toBe(false)
    expect(jornadasDoPet({ especie: 'gato', sexo: 'femea', castrado: true }).some((j) => j.tipo === 'gestante')).toBe(false)
    expect(jornadasDoPet({ especie: 'gato', sexo: 'femea', castrado: false }).some((j) => j.tipo === 'gestante')).toBe(true)
  })
  it('sugestão pela idade', () => {
    expect(jornadaSugerida(3)).toBe('filhote')
    expect(jornadaSugerida(9)).toBeNull()
    expect(jornadaSugerida(30)).toBe('adulto')
    expect(jornadaSugerida(null)).toBeNull()
  })
  it('situação das etapas e progresso', () => {
    const j = JORNADAS.find((x) => x.tipo === 'pos_operatorio')!
    const lista = situacaoDasEtapas(j, '2026-12-10', ['receita'], '2026-12-20')
    const por = Object.fromEntries(lista.map((l) => [l.etapa.id, l.situacao]))
    expect(por.receita).toBe('feita')
    expect(por.repouso).toBe('atrasada')
    expect(por.retorno).toBe('agora')
    expect(por.liberacao).toBe('depois')
    expect(progresso(j, ['receita', 'nao-existe']).feitas).toBe(1)
    expect(somarDias('2026-12-30', 3)).toBe('2027-01-02')
  })
})

describe('fitness', () => {
  it('guia de 1 a 9', () => {
    expect(GUIA_ESCORE.map((g) => g.escore)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(tendenciaEscore([{ escore: 6 }, { escore: 7 }])).toBe('desceu')
    expect(tendenciaEscore([{ escore: 6 }])).toBeNull()
  })
  it('meta e resumo do dia', () => {
    const meta = { minutos_dia: 40, intensidade_max: 'moderada' as const, limitacoes: null, definida_por: null }
    const lista = [
      { dia: '2026-12-20', minutos: 20, intensidade: 'leve' as const },
      { dia: '2026-12-20', minutos: 10, intensidade: 'intensa' as const },
      { dia: '2026-12-19', minutos: 30, intensidade: 'leve' as const },
    ]
    expect(resumoDoDia(lista, '2026-12-20', meta)).toEqual({ minutos: 30, porcentagem: 75, acimaDaIntensidade: true })
    expect(minutosPorDia(lista, ['2026-12-19', '2026-12-20'])).toEqual([30, 30])
    expect(validarMeta('3', 'leve', '', '')).toMatchObject({ ok: false })
    expect(validarMeta('45', 'leve', ' sem saltos ', ' Dra. Ana ')).toEqual({ ok: true, meta: { minutos_dia: 45, intensidade_max: 'leve', limitacoes: 'sem saltos', definida_por: 'Dra. Ana' } })
    expect(limitacoesDoPet(['otite', 'cardiaca'])).toEqual(['problema cardíaco'])
  })
})

describe('comportamento', () => {
  it('comando aprendido com 3 treinos bons seguidos', () => {
    const t = (dia: string, resultado: 'bom' | 'parcial') => ({ tipo: 'treino' as const, assunto: 'senta', resultado, dia })
    expect(estadoDoComando([], 'senta').estado).toBe('nao_comecou')
    expect(estadoDoComando([t('2026-12-18', 'bom'), t('2026-12-19', 'parcial'), t('2026-12-20', 'bom')], 'senta').estado).toBe('aprendendo')
    expect(estadoDoComando([t('2026-12-17', 'parcial'), t('2026-12-18', 'bom'), t('2026-12-19', 'bom'), t('2026-12-20', 'bom')], 'senta')).toEqual({ estado: 'aprendido', treinos: 4 })
    expect(new Set(COMANDOS.map((c) => c.valor)).size).toBe(COMANDOS.length)
  })
  it('frequentes e pedido de ajuda', () => {
    const c = (assunto: string, intensidade: number | null) => ({ tipo: 'comportamento' as const, assunto, resultado: null, dia: '2026-12-20', intensidade })
    const lista = [c('latidos', 4), c('latidos', 6), c('medo', null)]
    expect(maisFrequentes(lista)).toEqual([
      { assunto: 'latidos', vezes: 2, intensidadeMedia: 5 },
      { assunto: 'medo', vezes: 1, intensidadeMedia: null },
    ])
    expect(precisaDeAjuda(lista)).toBe(false)
    expect(precisaDeAjuda([...lista, c('agressividade', 2)])).toBe(true)
  })
})

describe('ambiente no diário', () => {
  it('só o ambiente já vale como registro e é conferido', () => {
    expect(validarDiario({ ...DIARIO_VAZIO, desencadeadores: ['calor'] })).toBeNull()
    expect(validarDiario({ ...DIARIO_VAZIO, umidade: 120 })).toMatch(/umidade/i)
    expect(validarDiario({ ...DIARIO_VAZIO, temperatura: 80 })).toMatch(/temperatura/i)
    expect(normalizarDiario({ ...DIARIO_VAZIO, desencadeadores: ['calor', ' calor', ''] }).desencadeadores).toEqual(['calor'])
  })
})

describe('suplemento pelo código de barras', async () => {
  const { SUPLEMENTO_FORM_VAZIO, formComProduto, limparCodigoBarras, montarSuplemento } = await import('../remedios/suplementos')
  it('limpa e confere o código', () => {
    expect(limparCodigoBarras(' 7891234567895 ')).toBe('7891234567895')
    expect(limparCodigoBarras('12')).toBeNull()
    expect(limparCodigoBarras('https://x.com/a b')).toBeNull()
  })
  it('preenche com produto conhecido, sem dose', () => {
    const f = formComProduto(SUPLEMENTO_FORM_VAZIO, '7891234567895', { nome: 'Ômega Pet', categoria: 'pele_pelagem', estoque_unidade: 'cápsulas', embalagem_qtd: 60, qtd_por_dose: 1.5 })
    expect(f).toMatchObject({ nome: 'Ômega Pet', categoria: 'pele_pelagem', embalagem: '60', porDose: '1,5', dose: '', codigoBarras: '7891234567895' })
    const r = montarSuplemento({ ...f, dose: '1 cápsula' }, 'p1', '2026-12-20')
    expect('registro' in r && r.registro.codigo_barras).toBe('7891234567895')
    expect(formComProduto(SUPLEMENTO_FORM_VAZIO, '7891234567895', null)).toEqual({ ...SUPLEMENTO_FORM_VAZIO, codigoBarras: '7891234567895' })
  })
})
