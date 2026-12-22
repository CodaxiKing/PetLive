import { describe, expect, it, vi } from 'vitest'
import { enquadrar } from '../mapa/enquadrar'
import { artigo, doPet, oPet } from '../pets/artigo'
import { barrasDeTamanho, type RegistroMarcacao } from '../saude/corpoRegras'
import { barrasDePeso } from '../saude/peso'

vi.mock('../lib/supabase', () => ({ supabase: {} }))

describe('artigo antes do nome do pet', () => {
  it('segue o sexo e fica no masculino quando não há', () => {
    expect(doPet({ nome: 'Nina', sexo: 'femea' })).toBe('da Nina')
    expect(oPet({ nome: 'Thor', sexo: 'macho' })).toBe('o Thor')
    expect(oPet({ nome: 'Mel', sexo: null })).toBe('o Mel')
    expect(artigo(null)).toBe('o')
  })
})

describe('barras do peso', () => {
  const r = (medido_em: string, peso: number) => ({ id: medido_em, medido_em, peso })
  it('usa a última pesagem de cada um dos 6 meses mais recentes', () => {
    const { titulo, itens } = barrasDePeso(['04', '05', '06', '07', '08', '09'].map((m, i) => r(`2026-${m}-10`, 10 + i)).concat(r('2026-09-20', 18.4), r('2026-10-01', 19)))
    expect(titulo).toBe('Peso por mês (kg)')
    expect(itens.map((i) => i.rotulo)).toEqual(['Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out'])
    expect(itens[4]).toMatchObject({ valor: 18.4, texto: '18,4' })
  })
  it('mostra cada pesagem quando todas são do mesmo mês', () => {
    expect(barrasDePeso([r('2026-12-01', 4), r('2026-12-15', 4.2)]).itens.map((i) => i.rotulo)).toEqual(['01/12', '15/12'])
  })
})

describe('barras do tamanho da marcação', () => {
  const r = (data: string, tamanho_mm: number | null) => ({ id: data, data, tamanho_mm, criado_em: data, observacao: null, foto_path: null }) as unknown as RegistroMarcacao
  it('ordena, ignora sem medida e usa uma unidade só', () => {
    expect(barrasDeTamanho([r('2026-12-15', 12), r('2026-10-02', 25), r('2026-11-12', null)])).toEqual({
      titulo: 'Tamanho (cm)',
      itens: [
        { id: '2026-10-02', valor: 25, texto: '2,5', rotulo: '02/10' },
        { id: '2026-12-15', valor: 12, texto: '1,2', rotulo: '15/12' },
      ],
    })
    expect(barrasDeTamanho([r('2026-12-15', 3)]).titulo).toBe('Tamanho (mm)')
  })
})

describe('enquadrar os pontos no mapa pequeno', () => {
  it('centraliza um ponto só', () => {
    expect(enquadrar([{ lat: -22.9, lng: -43.2 }])).toEqual({ centro: { lat: -22.9, lng: -43.2 }, zoom: 15 })
  })
  it('afasta até os dois pontos caberem', () => {
    const { centro, zoom } = enquadrar([{ lat: -22.9, lng: -43.2 }, { lat: -22.9, lng: -43.1 }])
    expect(centro.lng).toBeCloseTo(-43.15)
    // 0,1 grau em tiles de 512 px precisa caber em 240 px.
    expect((0.1 / 360) * 512 * 2 ** zoom).toBeLessThanOrEqual(250)
    expect(zoom).toBeGreaterThan(9)
  })
})
