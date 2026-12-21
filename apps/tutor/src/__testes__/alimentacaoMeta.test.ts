import { describe, expect, it } from 'vitest'
import { kcalDaPorcao, kcalDoDia, lerKcal, revisaoVencida, situacaoMeta, validarDieta, type DietaRascunho } from '../alimentacao/meta'
import { BASE_ALIMENTOS, consultarAlimentos } from '../alimentacao/consultor'
import { PACOTE_EMBUTIDO } from '../sos/conteudo'

const RASCUNHO: DietaRascunho = { abordagem: 'racao', kcal: '', dieta: '', profissional: 'Dra. Ana', tipoProfissional: 'veterinario', orientacoes: '', inicio: '2026-12-01', revisarEm: '' }

describe('validarDieta', () => {
  it('pede quem definiu e alguma meta', () => {
    expect(validarDieta({ ...RASCUNHO, profissional: '  ' })).toMatchObject({ ok: false })
    expect(validarDieta(RASCUNHO)).toMatchObject({ ok: false })
    expect(validarDieta({ ...RASCUNHO, abordagem: 'natural' })).toMatchObject({ ok: true })
  })
  it('confere kcal e datas', () => {
    expect(validarDieta({ ...RASCUNHO, kcal: '5' })).toMatchObject({ ok: false })
    expect(validarDieta({ ...RASCUNHO, kcal: '650,4' })).toMatchObject({ ok: true, dieta: { kcal_dia: 650 } })
    expect(validarDieta({ ...RASCUNHO, kcal: '600', revisarEm: '2026-11-01' })).toMatchObject({ ok: false })
    expect(validarDieta({ ...RASCUNHO, dieta: '  Renal ', revisarEm: '2027-01-10' })).toEqual({
      ok: true,
      dieta: { abordagem: 'racao', kcal_dia: null, dieta_terapeutica: 'Renal', profissional: 'Dra. Ana', tipo_profissional: 'veterinario', orientacoes: null, inicio: '2026-12-01', revisar_em: '2027-01-10' },
    })
  })
})

describe('calorias do dia', () => {
  const alimentos = [
    { id: 'r', kcal_por_100g: 360, kcal_por_unidade: null },
    { id: 's', kcal_por_100g: null, kcal_por_unidade: 80 },
    { id: 'x', kcal_por_100g: null, kcal_por_unidade: null },
  ]
  it('usa 100 g para gramas e a unidade para o resto', () => {
    expect(kcalDaPorcao(alimentos[0], 50, 'g')).toBe(180)
    expect(kcalDaPorcao(alimentos[1], 2, 'sache')).toBe(160)
    expect(kcalDaPorcao(alimentos[0], 1, 'xicara')).toBeNull()
  })
  it('soma pelo quanto comeu e conta o que não tem dado', () => {
    const r = kcalDoDia(
      [
        { alimento_id: 'r', quantidade: 100, unidade: 'g', comeu: 'tudo' },
        { alimento_id: 's', quantidade: 1, unidade: 'sache', comeu: 'parte' },
        { alimento_id: 'r', quantidade: 100, unidade: 'g', comeu: 'nada' },
        { alimento_id: 'x', quantidade: 1, unidade: 'unidade', comeu: null },
        { alimento_id: null, quantidade: 2, unidade: 'unidade', comeu: null },
      ],
      alimentos,
    )
    expect(r).toEqual({ kcal: 400, semDado: 2 })
  })
  it('situação e revisão', () => {
    expect(situacaoMeta(300, 600)).toEqual({ situacao: 'abaixo', porcentagem: 50 })
    expect(situacaoMeta(500, 600).situacao).toBe('perto')
    expect(situacaoMeta(600, 600).situacao).toBe('na_meta')
    expect(situacaoMeta(700, 600).situacao).toBe('acima')
    expect(revisaoVencida({ revisar_em: '2026-12-20' }, '2026-12-20')).toBe(true)
    expect(revisaoVencida({ revisar_em: null }, '2026-12-20')).toBe(false)
  })
  it('lerKcal', () => {
    expect(lerKcal('', 900)).toEqual({ ok: true, valor: null })
    expect(lerKcal('365,55', 900)).toEqual({ ok: true, valor: 365.6 })
    expect(lerKcal('1000', 900)).toEqual({ ok: false })
  })
})

describe('consultor de alimentos', () => {
  const toxicos = PACOTE_EMBUTIDO.toxicos
  it('acha tóxico pelo sinônimo e leva ao guia', () => {
    const [primeiro] = consultarAlimentos(BASE_ALIMENTOS, toxicos, 'passas', 'cao')
    expect(primeiro).toMatchObject({ nivel: 'toxico', toxicoId: 'uva' })
  })
  it('filtra pela espécie e põe tóxicos primeiro', () => {
    expect(consultarAlimentos(BASE_ALIMENTOS, toxicos, 'capim', 'cao')).toHaveLength(0)
    expect(consultarAlimentos(BASE_ALIMENTOS, toxicos, 'capim', 'gato')[0]).toMatchObject({ nivel: 'seguro' })
    const todos = consultarAlimentos(BASE_ALIMENTOS, toxicos, '', null)
    const primeiroNaoToxico = todos.findIndex((a) => a.nivel !== 'toxico')
    expect(todos.slice(primeiroNaoToxico).every((a) => a.nivel !== 'toxico')).toBe(true)
  })
  it('a base não repete um tóxico do pacote como seguro', () => {
    const nomesToxicos = toxicos.flatMap((t) => [t.nome, ...t.sinonimos].map((n) => n.toLowerCase()))
    for (const a of BASE_ALIMENTOS) expect(nomesToxicos).not.toContain(a.nome.toLowerCase())
    expect(new Set(BASE_ALIMENTOS.map((a) => a.id)).size).toBe(BASE_ALIMENTOS.length)
  })
})
