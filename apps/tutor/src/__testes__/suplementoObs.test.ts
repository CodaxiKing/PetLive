import { describe, expect, it } from 'vitest'
import { montarObservacao, resumoObservacoes, rotuloObservacao } from '../remedios/suplementoObs'

describe('efeitos e resultados do suplemento', () => {
  const hoje = '2026-12-15'

  it('confere a anotação', () => {
    expect(montarObservacao(null, 'x', hoje, hoje)).toHaveProperty('erro')
    expect(montarObservacao('resultado', '   ', hoje, hoje)).toEqual({ erro: 'Descreva o que você percebeu.' })
    expect(montarObservacao('resultado', 'a'.repeat(501), hoje, hoje)).toHaveProperty('erro')
    expect(montarObservacao('resultado', 'ok', null, hoje)).toEqual({ erro: 'Digite a data no formato dd/mm/aaaa.' })
    expect(montarObservacao('resultado', 'ok', '2026-12-16', hoje)).toEqual({ erro: 'A data não pode ser no futuro.' })
    expect(montarObservacao('efeito_adverso', '  Fezes moles ', '2026-12-10', hoje)).toEqual({ observacao: { tipo: 'efeito_adverso', texto: 'Fezes moles', data: '2026-12-10' } })
  })

  it('resume a lista', () => {
    expect(resumoObservacoes([])).toBe('')
    expect(resumoObservacoes([{ tipo: 'resultado' }])).toBe('1 resultado')
    expect(resumoObservacoes([{ tipo: 'resultado' }, { tipo: 'efeito_adverso' }, { tipo: 'resultado' }])).toBe('2 resultados · 1 efeito adverso')
    expect(resumoObservacoes([{ tipo: 'efeito_adverso' }, { tipo: 'efeito_adverso' }])).toBe('2 efeitos adversos')
    expect(rotuloObservacao('efeito_adverso')).toBe('Efeito adverso')
    expect(rotuloObservacao('outro')).toBe('Anotação')
  })
})
