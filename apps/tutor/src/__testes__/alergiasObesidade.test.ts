import { describe, expect, it } from 'vitest'
import { formParaRegistro, LEMBRETE_FORM_VAZIO } from '../lembretes/types'
import { ALERGIA_FORM_VAZIO, linhasAlergias, montarAlergia, ordenarAlergias, textoAlergias, type Alergia } from '../saude/alergias'
import type { RegistroCondicao } from '../saude/condicoesRegras'
import { minutosPorDia, registrosParaGrafico, resumoPasseios, resumoPeso, serieDePeso } from '../saude/obesidade'

const alergia = (nome: string, parte: Partial<Alergia> = {}): Alergia => ({ id: nome, pet_id: 'p1', tipo: 'outro', nome, gravidade: null, reacao: null, confirmada: false, ...parte })

describe('perfil de alergias', () => {
  const alergias = [
    alergia('Perfume'),
    alergia('Frango', { tipo: 'alimento', gravidade: 'leve', reacao: 'coceira', confirmada: true }),
    alergia('Dipirona', { tipo: 'medicamento', gravidade: 'grave' }),
  ]

  it('monta o mesmo texto da função alergias_texto do banco', () => {
    const restricoes = [{ alimento: 'FRANGO', observacao: null }, { alimento: 'Ovo', observacao: 'vomita' }]
    expect(textoAlergias({ alergias, restricoes }, ' pólen ')).toBe(
      'Dipirona (remédio, grave, suspeita); Frango (alimento, leve, confirmada pelo veterinário): coceira; Perfume (suspeita); Ovo (alimento): vomita; pólen',
    )
    expect(linhasAlergias({ alergias, restricoes })).toHaveLength(4)
    expect(textoAlergias({ alergias: [], restricoes: [] }, '  ')).toBeNull()
  })

  it('põe as graves primeiro sem mexer na lista original', () => {
    expect(ordenarAlergias(alergias).map((a) => a.nome)).toEqual(['Dipirona', 'Frango', 'Perfume'])
    expect(alergias[0]?.nome).toBe('Perfume')
  })

  it('confere o formulário', () => {
    const form = { ...ALERGIA_FORM_VAZIO, tipo: 'alimento' as const, nome: '  carne   bovina ' }
    expect(montarAlergia(form, alergias, null)).toEqual({ alergia: { tipo: 'alimento', nome: 'carne bovina', gravidade: null, reacao: null, confirmada: false } })
    expect(montarAlergia({ ...form, nome: ' ' }, [], null)).toHaveProperty('erro')
    expect(montarAlergia({ ...form, tipo: null }, [], null)).toHaveProperty('erro')
    expect(montarAlergia({ ...form, nome: 'frango' }, alergias, null)).toHaveProperty('erro')
    expect(montarAlergia({ ...form, nome: 'frango' }, alergias, 'Frango')).toHaveProperty('alergia')
  })
})

const reg = (dia: string, dados: RegistroCondicao['dados']): RegistroCondicao => ({
  id: dia, condicao_id: 'c1', pet_id: 'p1', registrado_em: new Date(`${dia}T09:00:00`).toISOString(), dados, observacao: null, foto_path: null,
})
const passeio = (dia: string, min: number, parte = {}) => ({ petId: 'p1', status: 'concluido', inicio: new Date(`${dia}T18:00:00`).getTime(), duracaoMs: min * 60_000, ...parte })

describe('obesidade ligada a Peso e Passeios', () => {
  const minutos = minutosPorDia(
    [passeio('2026-12-10', 20), passeio('2026-12-10', 15), passeio('2026-12-12', 30), passeio('2026-12-12', 99, { petId: 'p2' }), passeio('2026-12-13', 40, { status: 'ativo' })],
    'p1',
  )

  it('soma só passeios concluídos deste pet, por dia', () => {
    expect([...minutos]).toEqual([['2026-12-10', 35], ['2026-12-12', 30]])
    expect(resumoPasseios(minutos, '2026-12-15', 30)).toBe('2 dias com passeio em 30 dias, 65 min no total')
    expect(resumoPasseios(minutos, '2026-12-15', 4)).toBe('1 dia com passeio em 4 dias, 30 min no total')
    expect(resumoPasseios(minutos, '2026-12-15', 2)).toBe('Nenhum passeio gravado em 2 dias')
  })

  it('completa os gráficos sem repetir o que já foi anotado', () => {
    const lista = registrosParaGrafico([reg('2026-12-10', { atividade: 50 })], [{ peso: 9, medido_em: '2026-12-10' }], minutos)
    expect(lista.map((r) => r.dados)).toEqual([{ atividade: 50 }, { peso: 9 }, { atividade: 30 }])
  })

  it('resume o peso só com números', () => {
    const serie = serieDePeso([reg('2026-12-14', { peso: 9.5 })], [{ peso: 12, medido_em: '2025-01-01' }, { peso: 10.2, medido_em: '2026-10-01' }, { peso: 9.9, medido_em: '2026-12-14' }])
    expect(serie.map((p) => p.peso)).toEqual([12, 10.2, 9.5])
    expect(resumoPeso(serie, '2026-12-15')).toEqual({ atual: '9,5 kg em 14/12', mudanca: '0,7 kg a menos desde 01/10 (10,2 kg)' })
    expect(resumoPeso([], '2026-12-15')).toBeNull()
    expect(resumoPeso([{ peso: 12, medido_em: '2025-01-01' }], '2026-12-15')).toEqual({ atual: '12 kg em 01/01/2025', mudanca: null })
  })
})

describe('lembrete de uma condição', () => {
  it('só manda o vínculo quando existe', () => {
    expect(formParaRegistro({ ...LEMBRETE_FORM_VAZIO, titulo: 'x', condicao_id: 'c1' }, 'p1')).toHaveProperty('condicao_id', 'c1')
    expect(formParaRegistro({ ...LEMBRETE_FORM_VAZIO, titulo: 'x', condicao_id: null }, 'p1')).not.toHaveProperty('condicao_id')
  })
})
