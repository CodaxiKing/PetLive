import { describe, expect, it, vi } from 'vitest'
import { agruparPorDia, cuidadosPendentes, diaLocal, feitosNoDia, porPessoa, resumoHoje, rotuloDia, rotuloPendente, somarHoje, type CuidadoFeito, type LembreteDoDia } from '../cuidados/regras'
import { ITENS_ROTINA, descricaoItem, proximaDoItem } from '../lembretes/rotina'
import { proximaAposConclusao } from '../lembretes/types'
import type { Pet } from '../pets/types'

// A rotina grava pelo Supabase; aqui só as regras são exercitadas.
vi.mock('../lib/supabase', () => ({ supabase: {} }))

const lembrete = (id: string, proxima_em: string, extra: Partial<LembreteDoDia> = {}): LembreteDoDia => ({ id, pet_id: 'p', titulo: id, proxima_em, ativo: true, rotina_item: null, ...extra })
// Instantes sem fuso são lidos no fuso local: o teste vale em qualquer máquina.
const feito = (id: string, feito_em: string, feito_por: string | null = 'a'): CuidadoFeito => ({ id, pet_id: 'p', reminder_id: null, rotina_item: null, titulo: id, previsto_para: null, feito_em, feito_por })

describe('cuidados de hoje', () => {
  it('lista os lembretes do pet que vencem hoje ou estão atrasados', () => {
    const hoje = '2026-12-15'
    const lista = cuidadosPendentes(
      [
        lembrete('banho', '2026-12-15T09:00:00+00:00'),
        lembrete('unhas', '2026-12-12T09:00:00+00:00'),
        lembrete('amanha', '2026-12-16T09:00:00+00:00'),
        lembrete('outro-pet', '2026-12-15T09:00:00+00:00', { pet_id: 'q' }),
        lembrete('geral', '2026-12-15T09:00:00+00:00', { pet_id: null }),
        lembrete('desligado', '2026-12-15T09:00:00+00:00', { ativo: false }),
        lembrete('niver', '2026-12-15T09:00:00+00:00', { rotina_item: 'aniversario' }),
      ],
      'p',
      hoje,
    )
    expect(lista.map((c) => [c.lembrete.id, c.hora, c.atrasoDias])).toEqual([
      ['unhas', '09:00', 3],
      ['banho', '09:00', 0],
    ])
    expect(rotuloPendente(lista[0]!)).toBe('Atrasado 3 dias')
    expect(rotuloPendente({ ...lista[0]!, atrasoDias: 1 })).toBe('Atrasado 1 dia')
    expect(rotuloPendente(lista[1]!)).toBe('Hoje às 09:00')
  })

  it('resume o dia somando cuidados, doses e refeições', () => {
    expect(resumoHoje(somarHoje([]))).toBe('Nada previsto para hoje')
    expect(resumoHoje(somarHoje([{ pendentes: 0, feitos: 2 }, { pendentes: 0, feitos: 1 }]))).toBe('Tudo feito por hoje')
    expect(resumoHoje(somarHoje([{ pendentes: 2, feitos: 1 }, { pendentes: 1, feitos: 1 }]))).toBe('2 de 5 feitos')
    expect(resumoHoje({ pendentes: 1, feitos: 0 })).toBe('0 de 1 feito')
  })

  it('agrupa o histórico por dia local e conta por pessoa', () => {
    const feitos = [feito('a', '2026-12-15T08:00:00'), feito('b', '2026-12-15T20:00:00', 'b'), feito('c', '2026-12-14T23:30:00'), feito('d', '2026-11-30T10:00:00', null)]
    expect(diaLocal('2026-12-14T23:30:00')).toBe('2026-12-14')
    expect(feitosNoDia(feitos, '2026-12-15').map((f) => f.id)).toEqual(['b', 'a'])
    expect(agruparPorDia(feitos).map((g) => [g.dia, g.itens.map((f) => f.id).join('')])).toEqual([
      ['2026-12-15', 'ba'],
      ['2026-12-14', 'c'],
      ['2026-11-30', 'd'],
    ])
    expect(porPessoa(feitos)).toEqual([
      { autor: 'a', vezes: 2 },
      { autor: 'b', vezes: 1 },
      { autor: null, vezes: 1 },
    ])
    expect(rotuloDia('2026-12-15', '2026-12-15')).toBe('Hoje')
    expect(rotuloDia('2026-12-14', '2026-12-15')).toBe('Ontem')
    expect(rotuloDia('2026-11-30', '2026-12-15')).toBe('30 de nov')
    expect(rotuloDia('2025-12-31', '2026-01-02')).toBe('31 de dez de 2025')
  })
})

describe('novos itens da rotina', () => {
  const pet = { id: 'p', tutor_id: 't', nome: 'Mia', nascimento: null } as unknown as Pet
  const novos = ['tosa', 'unhas', 'ouvidos', 'escovacao', 'acessorios']

  it('existem, começam desligados e têm descrição e próxima data', () => {
    const agora = new Date(2026, 11, 15, 12, 0)
    for (const item of novos) {
      const definicao = ITENS_ROTINA.find((d) => d.item === item)
      expect(definicao, item).toBeDefined()
      expect(definicao!.padrao).toBe(false)
      expect(definicao!.titulo(pet)).toContain('Mia')
      expect(descricaoItem(definicao!, { ligado: true, dia: 10 }, pet)).toMatch(/^A cada |^Toda semana$/)
      const proxima = proximaDoItem(definicao!, { ligado: true, dia: 10 }, pet, '09:00', undefined, agora)
      expect(proxima).toMatch(/^\d{4}-\d{2}-\d{2}T09:00:00$/)
      expect(proxima! > '2026-12-15T12:00:00').toBe(true)
    }
    expect(new Set(ITENS_ROTINA.map((d) => d.item)).size).toBe(ITENS_ROTINA.length)
  })
})

describe('próxima data depois de concluir', () => {
  it('não devolve um lembrete atrasado para o passado', () => {
    const hoje = '2026-12-15'
    expect(proximaAposConclusao('2026-12-12T09:00:00+00:00', 'diario', 0, hoje)).toBe('2026-12-16T09:00:00+00:00')
    expect(proximaAposConclusao('2026-12-15T09:00:00+00:00', 'diario', 0, hoje)).toBe('2026-12-16T09:00:00+00:00')
    expect(proximaAposConclusao('2026-11-01T09:00:00+00:00', 'customizado', 15, hoje)).toBe('2026-12-16T09:00:00+00:00')
    expect(proximaAposConclusao('2026-12-01T09:00:00+00:00', 'semanal', 0, hoje)).toBe('2026-12-22T09:00:00+00:00')
    expect(proximaAposConclusao('2026-10-31T09:00:00+00:00', 'mensal', 0, hoje)).toBe('2026-12-30T09:00:00+00:00')
    expect(proximaAposConclusao('2026-12-20T09:00:00+00:00', 'semanal', 0, hoje)).toBe('2026-12-27T09:00:00+00:00')
  })

  it('não entra em laço com repetição sem passo', () => {
    expect(proximaAposConclusao('2026-12-01T09:00:00+00:00', 'customizado', 0, '2026-12-15')).toBe('2026-12-01T09:00:00+00:00')
  })
})
