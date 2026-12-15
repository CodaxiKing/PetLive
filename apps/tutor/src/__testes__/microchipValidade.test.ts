import { describe, expect, it } from 'vitest'
import { formatarMicrochip, normalizarMicrochip, validarMicrochip } from '../pets/microchip'
import { FORM_VAZIO, formParaRegistro, registroParaForm, validarFormularioPet, type Pet } from '../pets/types'
import { conferirValidade, lembreteDaValidade, ordenarPorValidade, resumoValidades, situacaoValidade, textoValidade } from '../saude/validade'

describe('microchip', () => {
  it('normaliza espaços, traços e minúsculas', () => {
    expect(normalizarMicrochip(' 982 000-123.456 789 ')).toBe('982000123456789')
    expect(normalizarMicrochip('0a1b2c3d4e')).toBe('0A1B2C3D4E')
    expect(normalizarMicrochip(null)).toBe('')
  })

  it('aceita vazio, 15 dígitos e chips antigos; recusa o resto', () => {
    expect(validarMicrochip('')).toBeNull()
    expect(validarMicrochip('982 000 123 456 789')).toBeNull()
    expect(validarMicrochip('0A1B2C3D4E')).toBeNull()
    expect(validarMicrochip('12345')).toMatch(/9 a 15/)
    expect(validarMicrochip('9820001234567890')).toMatch(/9 a 15/)
    expect(validarMicrochip('98200012345678ç')).toMatch(/números e letras/)
  })

  it('exibe 15 dígitos em grupos de 3', () => {
    expect(formatarMicrochip('982000123456789')).toBe('982 000 123 456 789')
    expect(formatarMicrochip('0A1B2C3D4E')).toBe('0A1B2C3D4E')
    expect(formatarMicrochip(null)).toBe('')
  })

  it('entra no cadastro do pet só quando preenchido e volta para o formulário', () => {
    const base = { ...FORM_VAZIO, nome: 'Mia' }
    expect(validarFormularioPet({ ...base, microchip: '123' })).toMatch(/9 a 15/)
    expect(validarFormularioPet({ ...base, microchip: '982 000 123 456 789' })).toBeNull()
    expect(formParaRegistro(base, 't')).not.toHaveProperty('microchip')
    expect(formParaRegistro({ ...base, microchip: '982 000 123 456 789' }, 't')).toMatchObject({ microchip: '982000123456789' })
    expect(registroParaForm({ nome: 'Mia', especie: 'gato', microchip: '982000123456789' } as Pet).microchip).toBe('982 000 123 456 789')
    expect(registroParaForm({ nome: 'Mia', especie: 'gato' } as Pet).microchip).toBe('')
  })
})

describe('validade', () => {
  const hoje = '2026-12-15'

  it('classifica vencido, vence logo e em dia', () => {
    expect(situacaoValidade(null, hoje)).toBeNull()
    expect(situacaoValidade('2026-12-14', hoje)).toEqual({ tipo: 'vencido', dias: -1 })
    expect(situacaoValidade('2026-12-15', hoje)).toEqual({ tipo: 'vence_logo', dias: 0 })
    expect(situacaoValidade('2027-01-14', hoje)).toEqual({ tipo: 'vence_logo', dias: 30 })
    expect(situacaoValidade('2027-01-15', hoje)).toEqual({ tipo: 'ok', dias: 31 })
  })

  it('escreve a situação em palavras', () => {
    expect(textoValidade(null, hoje)).toBe('Sem validade cadastrada')
    expect(textoValidade('2026-11-30', hoje)).toBe('Venceu em 30/11/2026')
    expect(textoValidade('2026-12-15', hoje)).toBe('Vence hoje')
    expect(textoValidade('2026-12-16', hoje)).toBe('Vence em 1 dia (16/12/2026)')
    expect(textoValidade('2026-12-25', hoje)).toBe('Vence em 10 dias (25/12/2026)')
    expect(textoValidade('2027-08-01', hoje)).toBe('Validade: 01/08/2027')
  })

  it('lê dd/mm/aaaa e mm/aaaa (último dia do mês)', () => {
    expect(conferirValidade('', hoje)).toEqual({ validade: null })
    expect(conferirValidade('01/03/2027', hoje)).toEqual({ validade: '2027-03-01' })
    expect(conferirValidade('02/2028', hoje)).toEqual({ validade: '2028-02-29' })
    expect(conferirValidade('12/2026', hoje)).toEqual({ validade: '2026-12-31' })
    expect(conferirValidade('10/11/2026', hoje)).toEqual({ validade: '2026-11-10' })
    expect(conferirValidade('13/2027', hoje)).toHaveProperty('erro')
    expect(conferirValidade('31/02/2027', hoje)).toHaveProperty('erro')
    expect(conferirValidade('01/01/1999', hoje)).toHaveProperty('erro')
    expect(conferirValidade('01/01/2040', hoje)).toHaveProperty('erro')
  })

  it('agenda o lembrete 7 dias antes, só quando ainda faz sentido', () => {
    expect(lembreteDaValidade('Ômega 3', 'Mia', '2027-03-01', hoje)).toEqual({ titulo: 'Ômega 3 (Mia) vence em 01/03/2027', proxima_em: '2027-02-22T09:00:00' })
    expect(lembreteDaValidade('Ração', 'Mia', '2026-12-23', hoje)).toEqual({ titulo: 'Ração (Mia) vence em 23/12/2026', proxima_em: '2026-12-16T09:00:00' })
    expect(lembreteDaValidade('Ração', 'Mia', '2026-12-22', hoje)).toBeNull()
    expect(lembreteDaValidade('Ração', 'Mia', '2026-12-01', hoje)).toBeNull()
    expect(lembreteDaValidade('Ração', 'Mia', null, hoje)).toBeNull()
    expect(lembreteDaValidade('x'.repeat(200), 'Mia', '2027-03-01', hoje)!.titulo).toHaveLength(120)
  })

  it('ordena pelo que vence antes e resume', () => {
    const itens = [
      { nome: 'Zinco', validade: null },
      { nome: 'Ração', validade: '2027-01-05' },
      { nome: 'Antipulgas', validade: '2026-12-01' },
      { nome: 'Biotina', validade: null },
      { nome: 'Ômega', validade: '2027-09-01' },
    ]
    expect(ordenarPorValidade(itens).map((i) => i.nome)).toEqual(['Antipulgas', 'Ração', 'Ômega', 'Biotina', 'Zinco'])
    expect(resumoValidades(itens, hoje)).toBe('1 vencido · 1 vence nos próximos 30 dias')
    expect(resumoValidades([{ validade: '2026-12-20' }, { validade: '2026-12-21' }], hoje)).toBe('2 vencem nos próximos 30 dias')
    expect(resumoValidades([{ validade: null }, { validade: '2028-01-01' }], hoje)).toBeNull()
  })
})
