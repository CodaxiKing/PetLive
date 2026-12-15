import { describe, expect, it } from 'vitest'
import { DIAS_ENTRE_PEDIDOS, ESTADO_INICIAL, MAXIMO_DE_PEDIDOS, MOMENTOS_MINIMOS, aposPedir, contarMomento, devePedir, enderecoDaLoja, lerEstado, type EstadoAvaliacao } from '../avaliacao/regras'

const com = (p: Partial<EstadoAvaliacao>): EstadoAvaliacao => ({ ...ESTADO_INICIAL, ...p })

describe('quando pedir a avaliação na loja', () => {
  it('não pede no primeiro uso nem antes de uma semana', () => {
    expect(devePedir(ESTADO_INICIAL, '2026-12-15')).toBe(false)
    expect(devePedir(com({ primeiroUso: '2026-12-10', momentos: 20 }), '2026-12-15')).toBe(false)
  })

  it('pede depois de uma semana de uso e de momentos positivos suficientes', () => {
    expect(devePedir(com({ primeiroUso: '2026-12-01', momentos: MOMENTOS_MINIMOS - 1 }), '2026-12-15')).toBe(false)
    expect(devePedir(com({ primeiroUso: '2026-12-01', momentos: MOMENTOS_MINIMOS }), '2026-12-15')).toBe(true)
    expect(devePedir(com({ primeiroUso: '2026-12-08', momentos: MOMENTOS_MINIMOS }), '2026-12-15')).toBe(true)
  })

  it('depois de pedir, espera o intervalo e exige novos momentos', () => {
    const pedido = aposPedir(com({ primeiroUso: '2026-01-01', momentos: 9 }), '2026-03-01')
    expect(pedido).toMatchObject({ momentos: 0, ultimoPedido: '2026-03-01', pedidos: 1 })
    const cheio = { ...pedido, momentos: MOMENTOS_MINIMOS }
    expect(devePedir(cheio, '2026-06-28')).toBe(false)
    expect(devePedir(cheio, '2026-06-29')).toBe(true)
    expect(devePedir({ ...pedido, momentos: 1 }, '2026-12-01')).toBe(false)
    expect(DIAS_ENTRE_PEDIDOS).toBe(120)
  })

  it('para de pedir no limite e quando o tutor já abriu a loja', () => {
    const pronto = com({ primeiroUso: '2025-01-01', momentos: 50 })
    expect(devePedir({ ...pronto, pedidos: MAXIMO_DE_PEDIDOS }, '2026-12-15')).toBe(false)
    expect(devePedir({ ...pronto, abriuLoja: true }, '2026-12-15')).toBe(false)
  })

  it('conta momentos e guarda o primeiro dia só uma vez', () => {
    const um = contarMomento(ESTADO_INICIAL, '2026-12-01')
    const dois = contarMomento(um, '2026-12-09')
    expect(dois).toMatchObject({ primeiroUso: '2026-12-01', momentos: 2 })
  })

  it('lê o que estava guardado sem quebrar com lixo', () => {
    expect(lerEstado(null)).toEqual(ESTADO_INICIAL)
    expect(lerEstado('não é json')).toEqual(ESTADO_INICIAL)
    expect(lerEstado('null')).toEqual(ESTADO_INICIAL)
    expect(lerEstado('{"primeiroUso":"ontem","momentos":-3,"pedidos":"2","abriuLoja":"sim"}')).toEqual(ESTADO_INICIAL)
    expect(lerEstado('{"primeiroUso":"2026-12-01","momentos":4.9,"ultimoPedido":"2026-12-10","pedidos":1,"abriuLoja":true}')).toEqual({
      primeiroUso: '2026-12-01',
      momentos: 4,
      ultimoPedido: '2026-12-10',
      pedidos: 1,
      abriuLoja: true,
    })
  })
})

describe('endereço do app na loja', () => {
  it('no Android usa o pacote quando não há endereço cadastrado', () => {
    expect(enderecoDaLoja('android', null, 'app.petlive.tutor')).toBe('https://play.google.com/store/apps/details?id=app.petlive.tutor&showAllReviews=true')
    expect(enderecoDaLoja('android', 'https://play.google.com/store/apps/details?id=x', 'app.petlive.tutor')).toBe('https://play.google.com/store/apps/details?id=x')
    expect(enderecoDaLoja('android', null, null)).toBeNull()
  })

  it('no iPhone só com o endereço cadastrado, já na tela de escrever avaliação', () => {
    expect(enderecoDaLoja('ios', null, 'app.petlive.tutor')).toBeNull()
    expect(enderecoDaLoja('ios', 'https://apps.apple.com/app/id123', null)).toBe('https://apps.apple.com/app/id123?action=write-review')
    expect(enderecoDaLoja('ios', 'https://apps.apple.com/app/id123?l=pt', null)).toBe('https://apps.apple.com/app/id123?l=pt&action=write-review')
  })

  it('fora do celular não há loja', () => {
    expect(enderecoDaLoja('web', 'https://apps.apple.com/app/id123', 'app.petlive.tutor')).toBeNull()
  })
})
