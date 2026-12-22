import { describe, expect, it } from 'vitest'
import {
  consumoDiarioG,
  fasesDaTransicao,
  formatarPeso,
  lembretesDaTransicao,
  montarTransicao,
  periodoFase,
  previsaoRacao,
  situacaoDaTransicao,
  somarDias,
  textoFase,
  textoPrevisaoRacao,
} from '../alimentacao/estoque'

const refeicao = (alimento_id: string, quantidade: number, unidade = 'g', ativo = true) => ({ alimento_id, quantidade, unidade, ativo })

describe('estoque de ração', () => {
  it('soma o consumo diário só quando tudo está em gramas', () => {
    expect(consumoDiarioG([refeicao('a', 80), refeicao('a', 70), refeicao('b', 50), refeicao('a', 500, 'g', false)], 'a')).toBe(150)
    expect(consumoDiarioG([refeicao('a', 80), refeicao('a', 1, 'xicara')], 'a')).toBeNull()
    expect(consumoDiarioG([refeicao('b', 80)], 'a')).toBeNull()
  })

  it('prevê o término e avisa quando falta uma semana ou menos', () => {
    const hoje = '2026-12-15'
    expect(previsaoRacao(3000, 150, hoje)).toEqual({ dias: 20, ate: '2027-01-03', baixo: false })
    expect(previsaoRacao(1050, 150, hoje)).toEqual({ dias: 7, ate: '2026-12-21', baixo: true })
    expect(previsaoRacao(100, 150, hoje)).toEqual({ dias: 0, ate: null, baixo: true })
    expect(previsaoRacao(null, 150, hoje)).toBeNull()
    expect(previsaoRacao(3000, null, hoje)).toBeNull()
    expect(previsaoRacao(3000, 0, hoje)).toBeNull()
    expect(textoPrevisaoRacao(previsaoRacao(3000, 150, hoje)!)).toBe('Dá para 20 dias, até 03/01')
    expect(textoPrevisaoRacao(previsaoRacao(200, 150, hoje)!)).toBe('Dá só para hoje')
    expect(textoPrevisaoRacao(previsaoRacao(100, 150, hoje)!)).toBe('Não dá para as refeições de hoje')
  })

  it('formata peso e soma dias atravessando o mês e o ano', () => {
    expect(formatarPeso(800)).toBe('800 g')
    expect(formatarPeso(10100)).toBe('10,1 kg')
    expect(formatarPeso(2000)).toBe('2 kg')
    expect(somarDias('2026-12-30', 3)).toBe('2027-01-02')
    expect(somarDias('2028-02-28', 1)).toBe('2028-02-29')
  })
})

describe('troca de ração', () => {
  const tamanhos = (dias: number) => fasesDaTransicao('2026-12-01', dias).map((f) => `${f.nova}:${periodoFase(f)}`)

  it('divide os dias em quatro fases, com a ração nova sozinha no último dia', () => {
    expect(tamanhos(7)).toEqual(['25:01/12 a 02/12', '50:03/12 a 04/12', '75:05/12 a 06/12', '100:07/12'])
    expect(tamanhos(5)).toEqual(['25:01/12 a 02/12', '50:03/12', '75:04/12', '100:05/12'])
    expect(tamanhos(10)).toEqual(['25:01/12 a 03/12', '50:04/12 a 06/12', '75:07/12 a 09/12', '100:10/12'])
    expect(tamanhos(14)).toEqual(['25:01/12 a 05/12', '50:06/12 a 09/12', '75:10/12 a 13/12', '100:14/12'])
    expect(textoFase(25)).toBe('75% da atual + 25% da nova')
    expect(textoFase(100)).toBe('Só a ração nova')
  })

  it('sabe em que dia e fase a troca está', () => {
    const t = { inicio: '2026-12-10', dias: 7 }
    expect(situacaoDaTransicao(t, '2026-12-08')).toEqual({ quando: 'antes', faltam: 2 })
    expect(situacaoDaTransicao(t, '2026-12-10')).toMatchObject({ quando: 'durante', dia: 1, fase: { nova: 25 } })
    expect(situacaoDaTransicao(t, '2026-12-13')).toMatchObject({ quando: 'durante', dia: 4, fase: { nova: 50 } })
    expect(situacaoDaTransicao(t, '2026-12-16')).toMatchObject({ quando: 'durante', dia: 7, fase: { nova: 100 } })
    expect(situacaoDaTransicao(t, '2026-12-17')).toEqual({ quando: 'depois' })
  })

  it('cria lembretes só para as fases que ainda vão começar', () => {
    const t = { inicio: '2026-12-10', dias: 7, para_nome: 'Ração Nova' }
    expect(lembretesDaTransicao(t, { nome: 'Thor', sexo: 'macho' }, '2026-12-13')).toEqual([
      { titulo: 'Troca de ração do Thor: 75% de Ração Nova', proxima_em: '2026-12-14T08:00:00' },
      { titulo: 'Troca de ração do Thor: só Ração Nova', proxima_em: '2026-12-16T08:00:00' },
    ])
    expect(lembretesDaTransicao(t, { nome: 'Thor', sexo: 'macho' }, '2026-12-10')).toHaveLength(4)
    expect(lembretesDaTransicao(t, { nome: 'Thor', sexo: 'macho' }, '2026-12-20')).toEqual([])
  })

  it('confere o começo da troca', () => {
    const hoje = '2026-12-15'
    const base = { deId: 'a', paraId: 'b', dias: 7, inicio: hoje }
    expect(montarTransicao(base, hoje, false)).toEqual({ ok: true })
    expect(montarTransicao(base, hoje, true)).toHaveProperty('erro')
    expect(montarTransicao({ ...base, paraId: 'a' }, hoje, false)).toEqual({ erro: 'A ração nova precisa ser diferente da atual.' })
    expect(montarTransicao({ ...base, deId: null }, hoje, false)).toHaveProperty('erro')
    expect(montarTransicao({ ...base, dias: 6 }, hoje, false)).toHaveProperty('erro')
    expect(montarTransicao({ ...base, inicio: '15/12/2026' }, hoje, false)).toHaveProperty('erro')
    expect(montarTransicao({ ...base, inicio: '2026-12-09' }, hoje, false)).toEqual({ ok: true })
    expect(montarTransicao({ ...base, inicio: '2026-12-08' }, hoje, false)).toHaveProperty('erro')
    expect(montarTransicao({ ...base, inicio: '2027-03-01' }, hoje, false)).toHaveProperty('erro')
  })
})
