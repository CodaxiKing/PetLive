import { describe, expect, it } from 'vitest'
import {
  CATEGORIAS_SUPLEMENTO,
  SUPLEMENTO_FORM_VAZIO,
  custoMensalCentavos,
  estoqueReposto,
  formatarQuantidade,
  fracaoEstoque,
  lerPreco,
  lerQuantidade,
  montarSuplemento,
  previsaoEstoque,
  textoEstoque,
  textoPrevisao,
  type Estoque,
  type SuplementoForm,
} from '../remedios/suplementos'

const HOJE = '2026-12-15'
const estoque = (e: Partial<Estoque> = {}): Estoque => ({
  estoque_unidade: 'cápsulas',
  estoque_atual: 20,
  embalagem_qtd: 60,
  qtd_por_dose: 1,
  custo_centavos: 8990,
  estoque_aviso_dias: 7,
  horarios: ['08:00', '20:00'],
  ...e,
})
const form = (f: Partial<SuplementoForm> = {}): SuplementoForm => ({
  ...SUPLEMENTO_FORM_VAZIO,
  nome: ' Ômega 3 ',
  categoria: 'pele_pelagem',
  dose: '1 cápsula',
  embalagem: '60',
  ...f,
})

describe('suplementos: números digitados', () => {
  it('lê quantidades com vírgula ou ponto e separa vazio de inválido', () => {
    expect(lerQuantidade('')).toBeNull()
    expect(lerQuantidade(' 1,5 ')).toBe(1.5)
    expect(lerQuantidade('0.25')).toBe(0.25)
    for (const ruim of ['0', '-1', '1,555', 'duas', '1/2']) expect(lerQuantidade(ruim)).toBeUndefined()
    expect(lerQuantidade('0', false)).toBe(0)
  })
  it('lê preço em reais para centavos', () => {
    expect(lerPreco('')).toBeNull()
    expect(lerPreco('89,90')).toBe(8990)
    expect(lerPreco('R$ 1.289,5')).toBe(128950)
    expect(lerPreco('0')).toBe(0)
    for (const ruim of ['abc', '-5', '1,999']) expect(lerPreco(ruim)).toBeUndefined()
  })
  it('formata quantidades sem zeros sobrando', () => {
    expect([20, 1.5, 0.25, 19.999].map(formatarQuantidade)).toEqual(['20', '1,5', '0,25', '20'])
  })
})

describe('suplementos: previsão de estoque', () => {
  it('conta os dias pelo consumo do dia e marca o último dia coberto', () => {
    expect(previsaoEstoque(estoque(), HOJE)).toEqual({ dias: 10, ultimoDia: '2026-12-24', baixo: false, acabou: false, consumoDia: 2 })
    // Meia dose a mais não vira um dia inteiro.
    expect(previsaoEstoque(estoque({ estoque_atual: 15 }), HOJE)?.dias).toBe(7)
    expect(previsaoEstoque(estoque({ estoque_atual: 40, qtd_por_dose: 0.5 }), HOJE)?.dias).toBe(40)
  })
  it('avisa na antecedência configurada e atravessa o ano', () => {
    expect(previsaoEstoque(estoque({ estoque_atual: 14 }), HOJE)?.baixo).toBe(true)
    expect(previsaoEstoque(estoque({ estoque_atual: 16 }), HOJE)?.baixo).toBe(false)
    expect(previsaoEstoque(estoque({ estoque_atual: 16, estoque_aviso_dias: 10 }), HOJE)?.baixo).toBe(true)
    expect(previsaoEstoque(estoque({ estoque_atual: 60, horarios: ['08:00'] }), HOJE)?.ultimoDia).toBe('2027-02-12')
  })
  it('diferencia acabou de não cobre o dia', () => {
    const umaDose = previsaoEstoque(estoque({ estoque_atual: 1 }), HOJE)!
    expect(umaDose).toMatchObject({ dias: 0, acabou: false, baixo: true, ultimoDia: '2026-12-14' })
    expect(textoPrevisao(umaDose)).toBe('Não cobre o dia de hoje')
    expect(textoPrevisao(previsaoEstoque(estoque({ estoque_atual: 0 }), HOJE)!)).toBe('Acabou')
    expect(textoPrevisao(previsaoEstoque(estoque({ estoque_atual: 2 }), HOJE)!)).toBe('Dura só mais 1 dia')
    expect(textoPrevisao(previsaoEstoque(estoque(), HOJE)!)).toBe('Dura cerca de 10 dias')
  })
  it('não prevê sem estoque, sem quantidade por dose ou sem horários', () => {
    for (const e of [{ estoque_atual: null }, { qtd_por_dose: null }, { qtd_por_dose: 0 }, { horarios: [] }]) {
      expect(previsaoEstoque(estoque(e), HOJE)).toBeNull()
    }
  })
  it('descreve o estoque e a fração da embalagem', () => {
    expect(textoEstoque(estoque())).toBe('20 de 60 cápsulas')
    // Depois de repor, o estoque pode passar do tamanho de uma embalagem.
    expect(textoEstoque(estoque({ estoque_atual: 80 }))).toBe('80 cápsulas')
    expect(textoEstoque(estoque({ embalagem_qtd: null, estoque_unidade: null, estoque_atual: 2.5 }))).toBe('2,5 unidades')
    expect(textoEstoque(estoque({ estoque_atual: null }))).toBeNull()
    expect(fracaoEstoque(estoque())).toBeCloseTo(1 / 3)
    expect(fracaoEstoque(estoque({ estoque_atual: 80 }))).toBe(1)
    expect(fracaoEstoque(estoque({ embalagem_qtd: null }))).toBeNull()
  })
  it('calcula o custo de 30 dias em centavos', () => {
    // R$ 89,90 por 60 cápsulas, 2 por dia: 60 cápsulas em 30 dias.
    expect(custoMensalCentavos(estoque())).toBe(8990)
    expect(custoMensalCentavos(estoque({ horarios: ['08:00'] }))).toBe(4495)
    expect(custoMensalCentavos(estoque({ custo_centavos: null }))).toBeNull()
    expect(custoMensalCentavos(estoque({ horarios: [] }))).toBeNull()
  })
  it('repõe somando ao que ainda tem', () => {
    expect(estoqueReposto(4, '60')).toBe(64)
    expect(estoqueReposto(null, '30,5')).toBe(30.5)
    expect(estoqueReposto(4, '')).toBeNull()
    expect(estoqueReposto(4, '0')).toBeNull()
    expect(estoqueReposto(4, 'muito')).toBeNull()
  })
})

describe('suplementos: cadastro', () => {
  const montar = (f: Partial<SuplementoForm> = {}) => montarSuplemento(form(f), 'pet', HOJE)
  it('monta a linha com estoque cheio quando não se informa o que tem agora', () => {
    expect(montar()).toEqual({
      registro: {
        pet_id: 'pet',
        tipo: 'suplemento',
        nome: 'Ômega 3',
        categoria: 'pele_pelagem',
        dose: '1 cápsula',
        prescrito_por: null,
        frequencia: '1x ao dia',
        horarios: ['08:00'],
        inicio: HOJE,
        fim: null,
        estoque_unidade: 'cápsulas',
        embalagem_qtd: 60,
        estoque_atual: 60,
        qtd_por_dose: 1,
        custo_centavos: null,
        foto_path: null,
      },
    })
  })
  it('respeita estoque parcial, estoque zero, preço, duração, horários e foto', () => {
    const r = montarSuplemento(form({ estoque: '12', preco: '89,90', duracaoDias: 30, horarios: ['20:00', '08:00', '20:00'], prescritoPor: ' Dra. Ana ' }), 'pet', HOJE, 'u/suplementos/1.jpg')
    expect(r).toMatchObject({ registro: { estoque_atual: 12, custo_centavos: 8990, fim: '2027-01-13', horarios: ['08:00', '20:00'], prescrito_por: 'Dra. Ana', foto_path: 'u/suplementos/1.jpg' } })
    expect(montar({ estoque: '0' })).toMatchObject({ registro: { estoque_atual: 0 } })
  })
  it('sem controle de estoque grava os campos de estoque vazios', () => {
    expect(montar({ controlarEstoque: false, embalagem: '', porDose: '' })).toMatchObject({
      registro: { estoque_unidade: null, embalagem_qtd: null, estoque_atual: null, qtd_por_dose: null, custo_centavos: null },
    })
  })
  it('aponta o primeiro problema do cadastro', () => {
    const erro = (f: Partial<SuplementoForm>) => (montar(f) as { erro: string }).erro
    expect(erro({ nome: '  ' })).toContain('nome')
    expect(erro({ categoria: null })).toContain('categoria')
    expect(erro({ dose: '' })).toContain('veterinário')
    expect(erro({ horarios: [] })).toContain('horário')
    expect(erro({ embalagem: '' })).toContain('embalagem')
    expect(erro({ embalagem: '0' })).toContain('embalagem')
    expect(erro({ porDose: 'uma' })).toContain('cada dose')
    expect(erro({ estoque: 'pouco' })).toContain('tem agora')
    expect(erro({ preco: 'caro' })).toContain('preço')
  })
  it('as categorias do app são as mesmas aceitas pelo banco', () => {
    expect(CATEGORIAS_SUPLEMENTO.map((c) => c.valor).sort()).toEqual(
      ['pele_pelagem', 'articulacoes', 'intestinal', 'nutricional', 'renal', 'comportamental', 'cognitiva', 'suporte'].sort(),
    )
  })
})
