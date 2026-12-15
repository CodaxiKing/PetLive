import { describe, expect, it } from 'vitest'
import {
  ALIMENTO_VAZIO,
  REFEICAO_VAZIA,
  formatarQuantidade,
  lerQuantidade,
  montarAlimento,
  montarRefeicao,
  montarRestricao,
  normalizarHorario,
  petiscosDoDia,
  refeicoesDoDia,
  resumoDoDia,
  textoRestricoes,
  totalDoPlano,
  type Alimento,
  type RefeicaoPlano,
  type RefeicaoServida,
} from '../alimentacao/regras'

const alimento = (id: string, nome: string): Alimento => ({ id, pet_id: 'p', nome, marca: null, tipo: 'racao_seca', composicao: null, embalagem_g: null, estoque_g: null, ativo: true })
const plano = (id: string, horario: string, quantidade = 80, extra: Partial<RefeicaoPlano> = {}): RefeicaoPlano => ({ id, pet_id: 'p', alimento_id: 'a1', horario, quantidade, unidade: 'g', observacao: null, ativo: true, ...extra })
const servida = (id: string, dia: string, extra: Partial<RefeicaoServida> = {}): RefeicaoServida => ({
  id,
  pet_id: 'p',
  plano_id: null,
  alimento_id: null,
  alimento_nome: 'Ração',
  tipo: 'refeicao',
  dia,
  servida_em: `${dia}T10:00:00Z`,
  quantidade: 80,
  unidade: 'g',
  comeu: null,
  observacao: null,
  ...extra,
})

describe('alimentação', () => {
  it('lê e formata quantidades', () => {
    expect(lerQuantidade('')).toBeNull()
    expect(lerQuantidade(' 0,5 ')).toBe(0.5)
    expect(lerQuantidade('150')).toBe(150)
    expect(lerQuantidade('0')).toBeUndefined()
    expect(lerQuantidade('1,234')).toBeUndefined()
    expect(lerQuantidade('abc')).toBeUndefined()
    expect(lerQuantidade('6000', 5000)).toBeUndefined()
    expect(formatarQuantidade(150, 'g')).toBe('150 g')
    expect(formatarQuantidade(1, 'xicara')).toBe('1 xícara')
    expect(formatarQuantidade(0.5, 'xicara')).toBe('0,5 xícara')
    expect(formatarQuantidade(1.5, 'xicara')).toBe('1,5 xícaras')
    expect(formatarQuantidade(2, 'sache')).toBe('2 sachês')
    expect(formatarQuantidade(null, 'g')).toBe('')
    expect(formatarQuantidade(3, null)).toBe('3')
  })

  it('normaliza horários', () => {
    expect(normalizarHorario('7:5')).toBe('07:05')
    expect(normalizarHorario('08:30:00')).toBe('08:30')
    expect(normalizarHorario('24:00')).toBeNull()
    expect(normalizarHorario('12:60')).toBeNull()
    expect(normalizarHorario('meio-dia')).toBeNull()
  })

  it('confere o cadastro do alimento e guarda a embalagem em gramas', () => {
    expect(montarAlimento(ALIMENTO_VAZIO)).toEqual({ erro: 'Digite o nome da ração ou do alimento.' })
    expect(montarAlimento({ ...ALIMENTO_VAZIO, nome: 'Ração X' })).toEqual({ erro: 'Escolha o tipo do alimento.' })
    expect(montarAlimento({ ...ALIMENTO_VAZIO, nome: 'Ração X', tipo: 'racao_seca', embalagem: 'dez' })).toHaveProperty('erro')
    expect(montarAlimento({ nome: '  Ração   Adulto ', marca: ' Marca ', tipo: 'racao_seca', composicao: ' Frango e arroz ', embalagem: '10,1', estoque: '2,5' })).toEqual({
      alimento: { nome: 'Ração Adulto', marca: 'Marca', tipo: 'racao_seca', composicao: 'Frango e arroz', embalagem_g: 10100, estoque_g: 2500 },
    })
    expect(montarAlimento({ ...ALIMENTO_VAZIO, nome: 'Ração X', tipo: 'racao_seca', estoque: '0' })).toMatchObject({ alimento: { estoque_g: 0 } })
    expect(montarAlimento({ ...ALIMENTO_VAZIO, nome: 'Ração X', tipo: 'racao_seca', estoque: 'muito' })).toHaveProperty('erro')
    expect(montarAlimento({ ...ALIMENTO_VAZIO, nome: 'Ração X', tipo: 'racao_seca', estoque: '500' })).toHaveProperty('erro')
    expect(montarAlimento({ ...ALIMENTO_VAZIO, nome: 'Sachê', tipo: 'racao_umida' })).toEqual({
      alimento: { nome: 'Sachê', marca: null, tipo: 'racao_umida', composicao: null, embalagem_g: null, estoque_g: null },
    })
  })

  it('confere a refeição do plano e não repete horário', () => {
    expect(montarRefeicao(REFEICAO_VAZIA)).toEqual({ erro: 'Escolha o alimento desta refeição.' })
    const base = { ...REFEICAO_VAZIA, alimentoId: 'a1' }
    expect(montarRefeicao({ ...base, horario: '25:00', quantidade: '80' })).toHaveProperty('erro')
    expect(montarRefeicao({ ...base, horario: '07:30', quantidade: '' })).toHaveProperty('erro')
    expect(montarRefeicao({ ...base, horario: '7:30', quantidade: '80' }, [{ horario: '07:30:00' }])).toEqual({ erro: 'Já existe uma refeição às 07:30.' })
    expect(montarRefeicao({ ...base, horario: '7:30', quantidade: '0,5', unidade: 'xicara', observacao: ' Molhar ' }, [{ horario: '19:00' }])).toEqual({
      refeicao: { alimento_id: 'a1', horario: '07:30', quantidade: 0.5, unidade: 'xicara', observacao: 'Molhar' },
    })
  })

  it('confere a restrição e não repete o alimento', () => {
    expect(montarRestricao(' ', 'alergia', '', [])).toHaveProperty('erro')
    expect(montarRestricao('Frango', null, '', [])).toEqual({ erro: 'Escolha o motivo da restrição.' })
    expect(montarRestricao('frango', 'alergia', '', [{ alimento: 'Frango' }])).toEqual({ erro: 'frango já está nas restrições.' })
    expect(montarRestricao('  Leite  de vaca ', 'intolerancia', ' Dá diarreia ', [{ alimento: 'Frango' }])).toEqual({
      restricao: { alimento: 'Leite de vaca', motivo: 'intolerancia', observacao: 'Dá diarreia' },
    })
    expect(textoRestricoes([{ id: '1', pet_id: 'p', alimento: 'Frango', motivo: 'alergia', observacao: null }, { id: '2', pet_id: 'p', alimento: 'Leite', motivo: 'orientacao_vet', observacao: null }])).toBe(
      'Frango (alergia), Leite (orientação do veterinário)',
    )
  })

  it('monta as refeições do dia em ordem, com servidas e atrasadas', () => {
    const hoje = '2026-12-15'
    const lista = refeicoesDoDia(
      [plano('p2', '19:00:00'), plano('p1', '07:30:00'), plano('p3', '12:00', 80, { ativo: false }), plano('p4', '13:00', 40, { alimento_id: 'sumiu' })],
      [alimento('a1', 'Ração Adulto')],
      [servida('s1', hoje, { plano_id: 'p1' }), servida('s0', '2026-12-14', { plano_id: 'p2' })],
      hoje,
      '14:00',
    )
    expect(lista.map((r) => [r.plano.id, r.plano.horario, Boolean(r.servida), r.atrasada, r.alimento?.nome ?? null])).toEqual([
      ['p1', '07:30', true, false, 'Ração Adulto'],
      ['p4', '13:00', false, true, null],
      ['p2', '19:00', false, false, 'Ração Adulto'],
    ])
    expect(resumoDoDia(lista)).toBe('1 de 3 refeições servidas')
    expect(resumoDoDia([])).toBe('Nenhuma refeição no plano')
    expect(resumoDoDia(lista.slice(0, 1))).toBe('Refeição do dia servida')
    expect(refeicoesDoDia([plano('p1', '07:30')], [], [], hoje, null)[0]!.atrasada).toBe(false)
  })

  it('soma o plano por unidade e separa os petiscos do dia', () => {
    expect(totalDoPlano([plano('a', '07:00', 80), plano('b', '19:00', 80), plano('c', '12:00', 1, { unidade: 'sache' }), plano('d', '13:00', 500, { ativo: false })])).toBe('160 g + 1 sachê')
    expect(totalDoPlano([])).toBe('')
    const dia = '2026-12-15'
    expect(
      petiscosDoDia([servida('r', dia), servida('b', dia, { tipo: 'petisco', servida_em: `${dia}T18:00:00Z` }), servida('a', dia, { tipo: 'petisco', servida_em: `${dia}T09:00:00Z` }), servida('x', '2026-12-14', { tipo: 'petisco' })], dia).map((s) => s.id),
    ).toEqual(['a', 'b'])
  })
})
