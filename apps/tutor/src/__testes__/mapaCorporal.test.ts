import { describe, expect, it } from 'vitest'
import {
  MAPA,
  REGIOES,
  emOrdem,
  especieDoMapa,
  evolucao,
  formatarTamanho,
  fotosDaMarcacao,
  haQuantoTempo,
  lerTamanho,
  parInicial,
  pontoDoToque,
  posicaoNoDesenho,
  regiaoDoPonto,
  rotuloRegiao,
  rotuloTipo,
  silhueta,
  validarRegistroMarcacao,
  type RegistroMarcacao,
} from '../saude/corpoRegras'

const reg = (id: string, data: string, tamanho_mm: number | null, foto_path: string | null = null): RegistroMarcacao => ({ id, marcacao_id: 'm', pet_id: 'p', data, tamanho_mm, observacao: null, foto_path })

describe('mapa corporal', () => {
  it('tem silhueta para cão e gato, dentro da tela de desenho', () => {
    expect(especieDoMapa('gato')).toBe('gato')
    expect(especieDoMapa('cao')).toBe('cao')
    expect(especieDoMapa(null)).toBe('cao')
    for (const especie of ['cao', 'gato'] as const) {
      const formas = silhueta(especie)
      expect(formas.length).toBeGreaterThan(6)
      for (const f of formas) {
        if (f.t === 'elipse') expect(f.cx + f.rx).toBeLessThanOrEqual(MAPA.largura)
        if (f.t === 'ret') expect(f.y + f.h).toBeLessThanOrEqual(MAPA.altura)
      }
    }
  })

  it('reconhece a região de pontos típicos do corpo', () => {
    expect(regiaoDoPonto(84, 40)).toBe('orelhas')
    expect(regiaoDoPonto(45, 72)).toBe('cabeca')
    expect(regiaoDoPonto(112, 85)).toBe('pescoco')
    expect(regiaoDoPonto(135, 100)).toBe('peito')
    expect(regiaoDoPonto(170, 70)).toBe('dorso')
    expect(regiaoDoPonto(215, 100)).toBe('flanco')
    expect(regiaoDoPonto(175, 125)).toBe('barriga')
    expect(regiaoDoPonto(112, 160)).toBe('pata_dianteira')
    expect(regiaoDoPonto(212, 160)).toBe('pata_traseira')
    expect(regiaoDoPonto(265, 60)).toBe('cauda')
  })

  it('todo ponto da tela cai em uma região conhecida', () => {
    const validas = new Set<string>(REGIOES.map((r) => r.valor))
    for (let x = 0; x <= MAPA.largura; x += 5) for (let y = 0; y <= MAPA.altura; y += 5) expect(validas.has(regiaoDoPonto(x, y))).toBe(true)
  })

  it('converte o toque em ponto guardado e espelha o lado direito', () => {
    expect(pontoDoToque(150, 50, 600, 'esquerdo')).toEqual({ x: 75, y: 25 })
    expect(pontoDoToque(150, 50, 600, 'direito')).toEqual({ x: 225, y: 25 })
    expect(pontoDoToque(-20, 9999, 300, 'esquerdo')).toEqual({ x: 0, y: 200 })
    const ponto = pontoDoToque(90, 120, 300, 'direito')
    expect(posicaoNoDesenho(ponto, 'direito')).toEqual({ x: 90, y: 120 })
    expect(posicaoNoDesenho({ x: 40, y: 10 }, 'esquerdo')).toEqual({ x: 40, y: 10 })
  })

  it('escreve os rótulos', () => {
    expect(rotuloRegiao('pata_dianteira', 'direito')).toBe('Pata dianteira, lado direito')
    expect(rotuloRegiao('inventada', 'esquerdo')).toBe('Corpo, lado esquerdo')
    expect(rotuloTipo('nodulo')).toBe('Nódulo ou caroço')
    expect(rotuloTipo('x')).toBe('Marcação')
  })

  it('lê e formata o tamanho', () => {
    expect(lerTamanho('')).toBeNull()
    expect(lerTamanho(' 12,5 ')).toBe(12.5)
    expect(lerTamanho('0')).toBeUndefined()
    expect(lerTamanho('501')).toBeUndefined()
    expect(lerTamanho('1,25')).toBeUndefined()
    expect(lerTamanho('abc')).toBeUndefined()
    expect(formatarTamanho(8)).toBe('8 mm')
    expect(formatarTamanho(12.5)).toBe('12,5 mm')
    expect(formatarTamanho(25)).toBe('2,5 cm')
  })

  it('valida o acompanhamento', () => {
    const hoje = '2026-12-15'
    expect(validarRegistroMarcacao({ data: hoje, tamanho_mm: 8, observacao: null, temFoto: false }, hoje)).toBeNull()
    expect(validarRegistroMarcacao({ data: hoje, tamanho_mm: null, observacao: null, temFoto: true }, hoje)).toBeNull()
    expect(validarRegistroMarcacao({ data: hoje, tamanho_mm: null, observacao: ' ', temFoto: false }, hoje)).toMatch(/tamanho/)
    expect(validarRegistroMarcacao({ data: '2026-12-16', tamanho_mm: 8, observacao: null, temFoto: false }, hoje)).toMatch(/futuro/)
    expect(validarRegistroMarcacao({ data: '15/12', tamanho_mm: 8, observacao: null, temFoto: false }, hoje)).toMatch(/data/)
  })

  it('resume a evolução só com fatos', () => {
    const registros = [reg('c', '2026-12-15', 12, 'f3'), reg('a', '2026-12-01', 8, 'f1'), reg('b', '2026-12-08', null, 'f2')]
    expect(emOrdem(registros).map((r) => r.id)).toEqual(['a', 'b', 'c'])
    expect(evolucao({ notada_em: '2026-11-28', resolvida_em: null }, registros, '2026-12-15')).toEqual({
      dias: 17,
      fotos: 3,
      primeiroTamanho: 8,
      ultimoTamanho: 12,
      medida: 'De 8 mm para 12 mm em 14 dias',
    })
    expect(evolucao({ notada_em: '2026-12-01', resolvida_em: '2026-12-05' }, [reg('a', '2026-12-01', 30)], '2026-12-15')).toEqual({
      dias: 4,
      fotos: 0,
      primeiroTamanho: 30,
      ultimoTamanho: 30,
      medida: null,
    })
    expect(evolucao({ notada_em: '2026-12-15', resolvida_em: null }, [], '2026-12-15').dias).toBe(0)
    expect(haQuantoTempo(0)).toBe('hoje')
    expect(haQuantoTempo(1)).toBe('há 1 dia')
    expect(haQuantoTempo(9)).toBe('há 9 dias')
  })

  it('monta o comparador com a primeira e a última foto', () => {
    const registros = [reg('c', '2026-12-15', 12, 'f3'), reg('a', '2026-12-01', 8, 'f1'), reg('b', '2026-12-08', 9)]
    const fotos = fotosDaMarcacao(registros)
    expect(fotos.map((f) => f.id)).toEqual(['a', 'c'])
    expect(parInicial(fotos)).toEqual({ antes: 'a', depois: 'c' })
    expect(parInicial(fotos.slice(0, 1))).toBeNull()
  })
})
