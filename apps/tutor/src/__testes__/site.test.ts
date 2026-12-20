import { describe, expect, it } from 'vitest'
import { enderecoSite, SITE_PADRAO } from '../lib/site'

describe('endereço do site nos links', () => {
  it('usa o domínio próprio sem variável ou com valor inválido', () => {
    expect(SITE_PADRAO).toBe('https://petlive.app')
    for (const valor of [undefined, '', '   ', 'petlive.app', 'ftp://petlive.app', 'https://user:senha@petlive.app']) {
      expect(enderecoSite(valor)).toBe(SITE_PADRAO)
    }
  })

  it('aceita o endereço do build e tira barra e caminho do fim', () => {
    expect(enderecoSite('https://petlive.app/')).toBe('https://petlive.app')
    expect(enderecoSite(' https://www.petlive.app/qualquer ')).toBe('https://www.petlive.app')
    expect(enderecoSite('http://localhost:3000')).toBe('http://localhost:3000')
  })
})
