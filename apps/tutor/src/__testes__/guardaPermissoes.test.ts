import { describe, expect, it } from 'vitest'
import { avisaNesteAparelho, dadosPermissao, pessoasQueCuidam, podeDistribuir, resumoPermissoes, rotuloResponsavel } from '../guarda/permissoes'
import { formParaRegistro, LEMBRETE_FORM_VAZIO } from '../lembretes/types'
import { comPermissoes, motivoSomenteLeitura } from '../premium/limites'

const tito = { user_id: 't', nome: 'Tito', voce: false }
const ana = { user_id: 'a', nome: 'Ana', voce: true, permissao: 'registrar' as const }
const vera = { user_id: 'v', nome: 'Vera', voce: false, permissao: 'ver' as const }

describe('permissões da guarda compartilhada', () => {
  it('sem permissão informada vale o acesso de antes', () => {
    expect(dadosPermissao(undefined).valor).toBe('administrar')
    expect(dadosPermissao('ver').rotulo).toBe('Só ver')
  })

  it('resume quando é igual em todos os pets e separa quando muda', () => {
    const pets = [{ id: '1', nome: 'Rex' }, { id: '2', nome: 'Mia' }]
    expect(resumoPermissoes(pets, { 1: 'ver', 2: 'ver' })).toBe('Só ver')
    expect(resumoPermissoes(pets, { 1: 'ver', 2: 'registrar' })).toBe('Rex: só ver · Mia: registrar')
    expect(resumoPermissoes(pets, undefined)).toBe('Administrar')
    expect(resumoPermissoes([], {})).toBe('')
  })

  it('pet que a conta só vê entra em somente leitura, com o motivo certo', () => {
    const base = { ativos: false, petsLimite: null, petsSomenteLeitura: [] }
    expect(comPermissoes(base, [])).toBe(base)
    const l = comPermissoes({ ...base, petsSomenteLeitura: ['p0'] }, [{ pet_id: 'p1', permissao: 'ver' }, { pet_id: 'p2', permissao: 'registrar' }])
    expect(l.petsSomenteLeitura).toEqual(['p0', 'p1'])
    expect(l.permissoes).toEqual({ p1: 'ver', p2: 'registrar' })
    expect(motivoSomenteLeitura(l, 'p1')).toContain('só para ver')
    expect(motivoSomenteLeitura(l, 'p0')).toContain('plano atual')
  })
})

describe('responsável pelo cuidado', () => {
  it('oferece o titular e quem registra, com Você primeiro', () => {
    expect(pessoasQueCuidam({ titular: tito, pessoas: [vera, ana] })).toEqual([{ id: 'a', nome: 'Você' }, { id: 't', nome: 'Tito' }])
    expect(pessoasQueCuidam(null)).toEqual([])
  })

  it('só distribui quando há com quem e quem usa o app registra', () => {
    expect(podeDistribuir({ titular: tito, pessoas: [ana] })).toBe(true)
    expect(podeDistribuir({ titular: { ...tito, voce: true }, pessoas: [vera] })).toBe(false)
    expect(podeDistribuir({ titular: tito, pessoas: [{ ...vera, voce: true }, { ...ana, voce: false }] })).toBe(false)
    expect(podeDistribuir(undefined)).toBe(false)
  })

  it('diz com quem o cuidado está', () => {
    const c = { titular: tito, pessoas: [ana] }
    expect(rotuloResponsavel(null, 'a', c)).toBeNull()
    expect(rotuloResponsavel('a', 'a', c)).toBe('Com você')
    expect(rotuloResponsavel('t', 'a', c)).toBe('Com Tito')
    expect(rotuloResponsavel('x', 'a', undefined)).toBe('Com outra pessoa')
  })

  it('a notificação do aparelho fica só com o responsável', () => {
    expect(avisaNesteAparelho({}, 'a')).toBe(true)
    expect(avisaNesteAparelho({ responsavel_id: 'a' }, 'a')).toBe(true)
    expect(avisaNesteAparelho({ responsavel_id: 't' }, 'a')).toBe(false)
  })

  it('o responsável só vai no lembrete de um pet', () => {
    const form = { ...LEMBRETE_FORM_VAZIO, titulo: 'x', responsavel_id: 'a' }
    expect(formParaRegistro({ ...form, pet_id: 'p' }, 't')).toHaveProperty('responsavel_id', 'a')
    expect(formParaRegistro(form, 't')).not.toHaveProperty('responsavel_id')
    expect(formParaRegistro({ ...form, pet_id: 'p', responsavel_id: null }, 't')).not.toHaveProperty('responsavel_id')
  })
})
