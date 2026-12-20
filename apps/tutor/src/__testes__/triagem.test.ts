import { describe, expect, it } from 'vitest'
import { PACOTE_EMBUTIDO } from '../sos/conteudo'
import { SINAIS_TRIAGEM, avaliarTriagem, sinaisDaEspecie } from '../sos/triagem'

describe('triagem do SOS', () => {
  it('nada marcado não dá resultado', () => {
    expect(avaliarTriagem(SINAIS_TRIAGEM, [])).toBeNull()
    expect(avaliarTriagem(SINAIS_TRIAGEM, ['nao-existe'])).toBeNull()
  })
  it('vale o sinal mais urgente', () => {
    expect(avaliarTriagem(SINAIS_TRIAGEM, ['coceira'])?.urgencia).toBe('observar')
    expect(avaliarTriagem(SINAIS_TRIAGEM, ['coceira', 'mancando'])?.urgencia).toBe('hoje')
    expect(avaliarTriagem(SINAIS_TRIAGEM, ['coceira', 'mancando', 'convulsao'])).toEqual({ urgencia: 'agora', situacoes: ['convulsao'] })
  })
  it('filtra pela espécie', () => {
    expect(sinaisDaEspecie(SINAIS_TRIAGEM, 'cao').some((s) => s.id === 'urina-gato')).toBe(false)
    expect(sinaisDaEspecie(SINAIS_TRIAGEM, 'gato').some((s) => s.id === 'urina-gato')).toBe(true)
    expect(sinaisDaEspecie(SINAIS_TRIAGEM, null)).toHaveLength(SINAIS_TRIAGEM.length)
  })
  it('conteúdo coerente com o pacote', () => {
    expect(new Set(SINAIS_TRIAGEM.map((s) => s.id)).size).toBe(SINAIS_TRIAGEM.length)
    const situacoes = new Set(PACOTE_EMBUTIDO.primeirosSocorros.map((s) => s.id))
    for (const s of SINAIS_TRIAGEM) if (s.situacao) expect(situacoes.has(s.situacao)).toBe(true)
    // Não é diagnóstico: nada de nome de remédio ou dose no texto.
    for (const s of SINAIS_TRIAGEM) expect(s.texto).not.toMatch(/\bmg\b|comprimido|dipirona|paracetamol/i)
    expect(PACOTE_EMBUTIDO.triagem).toBe(SINAIS_TRIAGEM)
  })
})
