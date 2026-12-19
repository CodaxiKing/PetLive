import { beforeEach, describe, expect, it, vi } from 'vitest'
import { categoriaDaLoja, lerFocoLoja, localDaLoja, lojasPorPerto, paramsMapaDaLoja, textoAPartirDe } from '../loja/lojasAba'

const m = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('../lib/supabase', () => ({ supabase: { rpc: m.rpc } }))

const loja = { id: 'l1', name: 'Clínica Boa', kind: 'clinica' as const, lat: -22.9, lng: -43.2, place_id: null, phone: '21999990000', address: 'Rua A, 10' }

describe('aba Lojas', () => {
  beforeEach(() => m.rpc.mockReset())

  it('consulta lojas_aba com o ponto, o raio e o tipo', async () => {
    m.rpc.mockResolvedValue({ data: [{ id: 'l1' }], error: null })
    expect(await lojasPorPerto({ lat: -22.9, lng: -43.2 }, 5, 'hotel')).toEqual([{ id: 'l1' }])
    expect(m.rpc).toHaveBeenCalledWith('lojas_aba', { p_lat: -22.9, p_lng: -43.2, p_raio_km: 5, p_kind: 'hotel' })
  })

  it('erro do banco vira exceção e resposta estranha vira lista vazia', async () => {
    m.rpc.mockResolvedValue({ data: null, error: { message: 'Entre na sua conta.' } })
    await expect(lojasPorPerto({ lat: 0, lng: 0 }, 5, null)).rejects.toThrow('Entre na sua conta.')
    m.rpc.mockResolvedValue({ data: { nao: 'lista' }, error: null })
    expect(await lojasPorPerto({ lat: 0, lng: 0 }, 5, null)).toEqual([])
  })

  it('usa o pin de lugar certo para cada tipo de loja', () => {
    expect(categoriaDaLoja('hotel')).toBe('hotelzinho')
    expect(categoriaDaLoja('passeador')).toBe('creche')
    expect(categoriaDaLoja('outro')).toBe('petshop')
    expect(categoriaDaLoja('banho_tosa')).toBe('banho_tosa')
  })

  it('mostra o bairro e a cidade ou cai no endereço', () => {
    expect(localDaLoja({ neighborhood: 'Tijuca', city: 'Rio', address: 'Rua A' })).toBe('Tijuca, Rio')
    expect(localDaLoja({ neighborhood: null, city: null, address: 'Rua A' })).toBe('Rua A')
    expect(localDaLoja({ neighborhood: null, city: null, address: null })).toBeNull()
  })

  it('escreve o preço mínimo', () => {
    expect(textoAPartirDe(9000).replace(/\s/g, ' ')).toBe('A partir de R$ 90,00')
    expect(textoAPartirDe(0)).toBe('Tem serviço grátis')
  })

  it('leva a loja até o mapa e o mapa lê de volta', () => {
    const params = paramsMapaDaLoja(loja)
    expect(params).not.toHaveProperty('lugar')
    expect(lerFocoLoja(params)).toEqual({
      lojaId: 'l1', lugarId: null, nome: 'Clínica Boa', categoria: 'clinica', lat: -22.9, lng: -43.2,
      telefone: '21999990000', endereco: 'Rua A, 10',
    })
    expect(lerFocoLoja(paramsMapaDaLoja({ ...loja, place_id: 'p9' }))?.lugarId).toBe('p9')
  })

  it('ignora foco incompleto ou fora do mundo', () => {
    expect(lerFocoLoja({})).toBeNull()
    expect(lerFocoLoja({ loja: 'l1', nome: 'X', lat: 'abc', lng: '1' })).toBeNull()
    expect(lerFocoLoja({ loja: 'l1', nome: 'X', lat: '95', lng: '1' })).toBeNull()
  })
})
