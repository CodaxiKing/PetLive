import { describe, expect, it } from 'vitest'
import { compararPeriodos, periodoAte, rotuloPeriodo, textoComparacao } from '../despesas/comparacao'
import { CATEGORIAS, ROTULO_CATEGORIA } from '../despesas/categorias'
import {
  mediaMensal,
  ordenarRecorrentes,
  preverMeses,
  proximoVencimento,
  situacaoRecorrente,
  somarMes,
  textoVencimento,
  validarRecorrente,
  vencimentoNoMes,
  type Recorrente,
} from '../despesas/recorrentes'
import { conferirRelatorio } from '../despesas/relatorio'

const rec = (v: Partial<Recorrente>): Recorrente => ({
  id: 'a', pet_id: null, categoria: 'plano_saude', valor_centavos: 10000, descricao: 'Plano', intervalo_meses: 1, dia: 10, proxima_em: '2026-12-10', ...v,
})

describe('categorias de despesa', () => {
  it('inclui as novas, sem repetir valor nem cor, com Outros por último', () => {
    const valores = CATEGORIAS.map((c) => c.valor)
    for (const nova of ['suplementos', 'exames', 'vacinas', 'plano_saude', 'brinquedos']) expect(valores).toContain(nova)
    expect(new Set(valores).size).toBe(valores.length)
    expect(new Set(CATEGORIAS.map((c) => c.cor)).size).toBe(CATEGORIAS.length)
    expect(valores.at(-1)).toBe('outros')
    expect(ROTULO_CATEGORIA.plano_saude).toBe('Plano de saúde')
  })

  it('o relatório exportado aceita as categorias novas', () => {
    const r = { mes: '2026-12', pet_nome: 'Mia', itens: [{ id: 'x', data: '2026-12-01', categoria: 'vacinas', valor_centavos: 100, anotacao: null, pet_nome: 'Mia' }] }
    expect(conferirRelatorio(r, '2026-12')).toBe(r)
  })
})

describe('despesas recorrentes', () => {
  it('soma meses atravessando o ano, para frente e para trás', () => {
    expect(somarMes('2026-11', 2)).toBe('2027-01')
    expect(somarMes('2026-01', -1)).toBe('2025-12')
    expect(somarMes('2026-06', 0)).toBe('2026-06')
    expect(somarMes('2026-12', -23)).toBe('2025-01')
  })

  it('mantém o dia do vencimento e usa o último dia em mês curto', () => {
    expect(vencimentoNoMes('2027-02', 31)).toBe('2027-02-28')
    expect(vencimentoNoMes('2028-02', 31)).toBe('2028-02-29')
    expect(proximoVencimento('2027-01-31', 1, 31)).toBe('2027-02-28')
    // Não escorrega: depois de fevereiro volta para o dia 31.
    expect(proximoVencimento('2027-02-28', 1, 31)).toBe('2027-03-31')
    expect(proximoVencimento('2026-12-10', 12, 10)).toBe('2027-12-10')
    expect(proximoVencimento('2026-11-15', 3, 15)).toBe('2027-02-15')
  })

  it('diz se venceu, vence hoje ou vai vencer', () => {
    expect(situacaoRecorrente('2026-12-14', '2026-12-15')).toBe('atrasada')
    expect(situacaoRecorrente('2026-12-15', '2026-12-15')).toBe('hoje')
    expect(situacaoRecorrente('2026-12-16', '2026-12-15')).toBe('futura')
    expect(textoVencimento('2026-12-05', '2026-12-15')).toBe('Venceu em 05/12')
    expect(textoVencimento('2026-12-15', '2026-12-15')).toBe('Vence hoje')
    expect(textoVencimento('2027-01-05', '2026-12-15')).toBe('Vence em 05/01/2027')
  })

  it('prevê os próximos meses pelos vencimentos', () => {
    const p = preverMeses([
      rec({ id: 'mensal' }),
      rec({ id: 'tri', valor_centavos: 30000, intervalo_meses: 3, proxima_em: '2027-01-20', dia: 20, descricao: 'Antipulgas' }),
      rec({ id: 'anual', valor_centavos: 50000, intervalo_meses: 12, proxima_em: '2027-08-01', dia: 1 }),
    ], '2026-12', 6)
    expect(p.map((m) => m.mes)).toEqual(['2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05'])
    expect(p.map((m) => m.total_centavos)).toEqual([10000, 40000, 10000, 10000, 40000, 10000])
    expect(p[1].itens.map((i) => i.id)).toEqual(['mensal', 'tri'])
  })

  it('deixa de fora o que venceu antes do mês inicial e filtra por pet', () => {
    const atrasada = rec({ proxima_em: '2026-10-10' })
    // Outubro e novembro ficaram para trás; dezembro em diante entra.
    expect(preverMeses([atrasada], '2026-12', 2).map((m) => m.total_centavos)).toEqual([10000, 10000])
    const lista = [rec({ id: 'todos' }), rec({ id: 'mia', pet_id: 'mia' }), rec({ id: 'tom', pet_id: 'tom' })]
    expect(preverMeses(lista, '2026-12', 1, 'mia')[0].itens.map((i) => i.id).sort()).toEqual(['mia', 'todos'])
    expect(preverMeses(lista, '2026-12', 1)[0].total_centavos).toBe(30000)
    expect(preverMeses([], '2026-12', 3).every((m) => m.total_centavos === 0 && m.itens.length === 0)).toBe(true)
  })

  it('calcula a média mensal dividindo pelo intervalo', () => {
    expect(mediaMensal([rec({}), rec({ valor_centavos: 120000, intervalo_meses: 12 }), rec({ valor_centavos: 30000, intervalo_meses: 3 })])).toBe(30000)
    expect(mediaMensal([rec({ pet_id: 'tom' }), rec({})], 'mia')).toBe(10000)
    expect(mediaMensal([])).toBe(0)
  })

  it('ordena por vencimento', () => {
    expect(ordenarRecorrentes([rec({ id: 'b', proxima_em: '2027-01-01' }), rec({ id: 'a', proxima_em: '2026-12-01' })]).map((r) => r.id)).toEqual(['a', 'b'])
  })

  it('valida nome, valor e data', () => {
    const ok = { descricao: 'Plano', valor_centavos: 100, proxima_em: '2026-12-10' }
    expect(validarRecorrente(ok)).toBeNull()
    expect(validarRecorrente({ ...ok, descricao: '  ' })).toMatch(/nome/)
    expect(validarRecorrente({ ...ok, descricao: 'x'.repeat(81) })).toMatch(/80/)
    expect(validarRecorrente({ ...ok, valor_centavos: 0 })).toMatch(/valor/)
    expect(validarRecorrente({ ...ok, valor_centavos: 100000001 })).toMatch(/alto/)
    expect(validarRecorrente({ ...ok, proxima_em: null })).toMatch(/vencimento/)
  })
})

describe('comparação entre períodos', () => {
  const g = (data: string, categoria: 'racao' | 'veterinario' | 'vacinas', valor_centavos: number, pet_id: string | null = null) => ({ data, categoria, valor_centavos, pet_id })
  const gastos = [
    g('2026-12-03', 'racao', 20000),
    g('2026-12-20', 'veterinario', 30000, 'mia'),
    g('2026-11-05', 'racao', 25000),
    g('2026-11-09', 'vacinas', 15000, 'tom'),
    g('2026-10-01', 'racao', 99999),
  ]

  it('monta períodos vizinhos de mesmo tamanho', () => {
    expect(periodoAte('2026-12', 1)).toEqual({ inicio: '2026-12', fim: '2026-12' })
    expect(periodoAte('2027-01', 3)).toEqual({ inicio: '2026-11', fim: '2027-01' })
    const c = compararPeriodos([], '2027-01', 3)
    expect(c.anterior).toEqual({ inicio: '2026-08', fim: '2026-10' })
    expect(rotuloPeriodo(c.atual)).toBe('nov/26 a jan/27')
    expect(rotuloPeriodo(periodoAte('2026-12', 1))).toBe('dez/26')
  })

  it('compara total e categorias, com a maior diferença primeiro', () => {
    const c = compararPeriodos(gastos, '2026-12', 1)
    expect([c.totalAtual, c.totalAnterior, c.diferenca, c.variacaoPct]).toEqual([50000, 40000, 10000, 25])
    expect(c.categorias.map((l) => [l.categoria, l.atual, l.anterior, l.diferenca])).toEqual([
      ['veterinario', 30000, 0, 30000],
      ['vacinas', 0, 15000, -15000],
      ['racao', 20000, 25000, -5000],
    ])
    expect(textoComparacao(c)).toBe('25% a mais que no período anterior.')
  })

  it('filtra por pet mantendo o gasto de todos os pets', () => {
    const c = compararPeriodos(gastos, '2026-12', 1, 'mia')
    expect([c.totalAtual, c.totalAnterior]).toEqual([50000, 25000])
    expect(c.categorias.some((l) => l.categoria === 'vacinas')).toBe(false)
  })

  it('não inventa porcentagem sem período anterior', () => {
    const c = compararPeriodos([g('2026-12-03', 'racao', 100)], '2026-12', 1)
    expect(c.variacaoPct).toBeNull()
    expect(textoComparacao(c)).toMatch(/período anterior para comparar/)
    expect(textoComparacao(compararPeriodos([], '2026-12', 1))).toMatch(/Nada registrado/)
    expect(textoComparacao({ totalAtual: 100, totalAnterior: 100, variacaoPct: 0 })).toMatch(/igual/)
    expect(textoComparacao({ totalAtual: 50, totalAnterior: 100, variacaoPct: -50 })).toBe('50% a menos que no período anterior.')
  })
})
