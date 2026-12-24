import { describe, expect, it } from 'vitest'
import { comparar, mesesDoResumo, resumirMes, rotuloMes, somarMes, type LinhasMes } from '../pets/resumoMensal'

const agora = new Date(2026, 11, 20, 12).getTime()
const c = { petId: 'p1', tutorId: 't1', agora }
const vazias: LinhasMes = { pesos: [], vacinas: [], vermifugos: [], consultas: [], doses: [], diario: [], despesas: [], passeios: [] }
const passeio = (id: string, fim: Date, extra = {}) => ({ id, tutorId: 't1', petId: 'p1', status: 'concluido' as const, inicio: fim.getTime() - 60000, fim: fim.getTime(), distanciaM: 1500, duracaoMs: 60000, ...extra })

describe('meses do resumo', () => {
  it('atravessa o ano e não oferece mês de antes do pet', () => {
    expect(somarMes('2026-01', -1)).toBe('2025-12')
    expect(rotuloMes('2026-03')).toBe('Março de 2026')
    expect(mesesDoResumo({ nascimento: '2026-10-05', criado_em: '2026-11-01T10:00:00Z' }, agora)).toEqual(['2026-12', '2026-11', '2026-10'])
    expect(mesesDoResumo({ nascimento: '2019-01-01' }, agora)).toHaveLength(12)
    expect(mesesDoResumo({}, agora)).toEqual(['2026-12'])
  })
})

describe('resumo do mês', () => {
  it('conta só o mês, o pet e a conta, sem o que ainda vai acontecer', () => {
    const r = resumirMes({
      ...vazias,
      passeios: [passeio('a', new Date(2026, 11, 2)), passeio('a', new Date(2026, 11, 2)), passeio('b', new Date(2026, 10, 2)), passeio('c', new Date(2026, 11, 3), { petId: 'p2' }), passeio('d', new Date(2026, 11, 3), { tutorId: 't2' })],
      doses: [{ confirmada_em: new Date(2026, 11, 1).toISOString() }, { confirmada_em: null }],
      diario: [{ data: '2026-12-01' }, { data: '2026-12-01' }],
      consultas: [{ motivo: 'Check-up', realizada_em: '2026-12-28' }],
    }, '2026-12', c)
    expect(r.atual).toMatchObject({ passeios: 1, distanciaM: 1500, doses: 1, diasDiario: 1, consultas: 0 })
    expect(r.anterior.passeios).toBe(1)
    expect(r.vencimentos).toEqual([{ texto: 'Consulta: Check-up', data: '2026-12-28', atrasado: false }])
  })
  it('compara o peso com a última pesagem de antes do mês, mesmo de meses atrás', () => {
    const pesos = [{ peso: '10.50', medido_em: '2026-12-10' }, { peso: 10, medido_em: '2026-12-01' }, { peso: '9.75', medido_em: '2026-08-01' }]
    expect(resumirMes({ ...vazias, pesos }, '2026-12', c)).toMatchObject({ atual: { peso: 10.5 }, variacaoPeso: 0.75 })
    expect(resumirMes({ ...vazias, pesos }, '2026-08', c).variacaoPeso).toBeNull()
  })
  it('vence só a dose mais nova de cada vacina, com o atraso marcado', () => {
    const l = {
      ...vazias,
      vacinas: [
        { nome: 'V10', aplicada_em: '2025-01-01', proxima_dose: '2026-01-01' },
        { nome: 'v10 ', aplicada_em: '2026-01-05', proxima_dose: '2027-01-05' },
        { nome: 'Raiva', aplicada_em: '2025-12-01', proxima_dose: '2026-12-01' },
        { nome: 'Gripe', aplicada_em: '2026-11-01', proxima_dose: '2027-11-01' },
      ],
      vermifugos: [{ produto: 'A', aplicado_em: '2026-06-01', proxima_dose: '2026-09-01' }, { produto: 'B', aplicado_em: '2026-09-10', proxima_dose: '2026-12-22' }],
    }
    expect(resumirMes(l, '2026-12', c).vencimentos).toEqual([
      { texto: 'Vacina Raiva', data: '2026-12-01', atrasado: true },
      { texto: 'Vermífugo', data: '2026-12-22', atrasado: false },
      { texto: 'Vacina v10', data: '2027-01-05', atrasado: false },
    ])
    expect(resumirMes(l, '2026-11', c).vencimentos).toEqual([])
  })
  it('soma os gastos por categoria, do maior para o menor', () => {
    const r = resumirMes({ ...vazias, despesas: [
      { valor_centavos: 1000, categoria: 'racao' as never, data: '2026-12-01' },
      { valor_centavos: 5000, categoria: 'saude' as never, data: '2026-12-02' },
      { valor_centavos: 500, categoria: 'racao' as never, data: '2026-12-03' },
      { valor_centavos: 9900, categoria: 'racao' as never, data: '2026-11-03' },
    ] }, '2026-12', c)
    expect(r.gastos).toEqual([{ categoria: 'saude', centavos: 5000 }, { categoria: 'racao', centavos: 1500 }])
    expect(r.atual.gastoCentavos).toBe(6500)
    expect(r.anterior.gastoCentavos).toBe(9900)
  })
  it('sabe quando não há nada e diz a comparação em palavras', () => {
    expect(resumirMes(vazias, '2026-12', c).vazio).toBe(true)
    expect(comparar(5, 3, '2026-12')).toBe('2 a mais que em novembro')
    expect(comparar(1, 3, '2026-01')).toBe('2 a menos que em dezembro')
    expect(comparar(3, 3, '2026-12')).toBe('Igual a novembro')
    expect(comparar(0, 0, '2026-12')).toBeNull()
  })
})
