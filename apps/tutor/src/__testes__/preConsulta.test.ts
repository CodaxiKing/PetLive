import { describe, expect, it } from 'vitest'
import { todasAsPaginas } from '../lib/paginas'
import { CATALOGO_EMBUTIDO } from '../saude/condicoesCatalogo'
import type { CondicaoPet, RegistroCondicao } from '../saude/condicoesRegras'
import { DIARIO_VAZIO, type RegistroDiario } from '../saude/diarioRegras'
import { mudancasDesdeConsulta, ultimaConsulta } from '../saude/preConsulta'
import { htmlRelatorio, lerOcultas, relatorioTemDados, type DadosRelatorio, type TratamentoRelatorio } from '../saude/relatorioVet'

const hoje = '2026-12-15'
const definicao = (tipo: string) => CATALOGO_EMBUTIDO.find((c) => c.tipo === tipo)!
const condicao = (id: string, tipo: string, extra: Partial<CondicaoPet> = {}): CondicaoPet => ({
  id, pet_id: 'p1', tipo, diagnosticada_em: '2026-01-10', veterinario: null, observacao: null, ativa: true, encerrada_em: null, criado_em: '2026-01-10T12:00:00Z', ...extra,
})
const reg = (dia: string, dados: RegistroCondicao['dados']): RegistroCondicao => ({
  id: `${dia}-${Math.random()}`, condicao_id: 'c', pet_id: 'p1', registrado_em: new Date(`${dia}T09:30:00`).toISOString(), dados, observacao: null, foto_path: null,
})
const dia = (data: string, extra: Partial<RegistroDiario>): RegistroDiario => ({ ...DIARIO_VAZIO, id: data, pet_id: 'p1', data, ...extra })
const remedio = (nome: string, extra: Partial<TratamentoRelatorio>): TratamentoRelatorio => ({
  id: nome, nome, dose: null, frequencia: null, tipo: 'remedio', inicio: '2026-01-01', fim: null, ativo: true, condicao_id: null, dosesDadas: 0, ...extra,
})

/** Consulta em 06/12: o relatório cobre 10 dias e compara com 26/11 a 05/12. */
const base = (extra: Partial<DadosRelatorio> = {}): DadosRelatorio => ({
  pet: { nome: 'Mia', especie: 'gato', raca: null, sexo: null, nascimento: null, castrado: null, peso_atual: null, alergias: 'Frango' },
  tutor: null, hoje, dias: 10, condicoes: [], diario: [], tratamentos: [], pesos: [], vacinas: [], consultas: [], fotos: {}, ...extra,
})
const itens = (d: DadosRelatorio, secao: string) => mudancasDesdeConsulta(d).find((g) => g.secao === secao)?.itens

describe('última consulta', () => {
  it('ignora a de hoje e as agendadas e conta o dia dela', () => {
    const lista = ['2026-12-20', '2026-12-15', '2026-10-01', '2026-12-06'].map((realizada_em) => ({ motivo: 'Retorno', realizada_em }))
    expect(ultimaConsulta(lista, hoje)).toEqual({ consulta: { motivo: 'Retorno', realizada_em: '2026-12-06', limitada: false }, dias: 10 })
    expect(ultimaConsulta(lista.slice(0, 2), hoje)).toBeNull()
  })
  it('limita consultas antigas', () => {
    expect(ultimaConsulta([{ motivo: 'V10', realizada_em: '2024-01-01' }], hoje)).toEqual({ consulta: { motivo: 'V10', realizada_em: '2024-01-01', limitada: true }, dias: 365 })
  })
})

describe('o que mudou', () => {
  it('sem registros, sem mudanças', () => expect(mudancasDesdeConsulta(base())).toEqual([]))

  it('peso: compara com a pesagem da consulta ou a última antes dela', () => {
    expect(itens(base({ pesos: [{ peso: 4.5, medido_em: '2026-12-06' }, { peso: 4.2, medido_em: '2026-12-14' }, { peso: 5, medido_em: '2026-10-01' }] }), 'peso')).toEqual(['De 4,5 kg (06/12/2026) para 4,2 kg (14/12/2026): -0,3 kg'])
    expect(itens(base({ pesos: [{ peso: 4.2, medido_em: '2026-12-14' }] }), 'peso')).toEqual(['4,2 kg em 14/12/2026, sem pesagem anterior para comparar'])
    expect(itens(base({ pesos: [{ peso: 4.2, medido_em: '2026-12-01' }] }), 'peso')).toBeUndefined()
  })

  it('diário: sintomas novos, repetidos e que sumiram', () => {
    const diario = [
      dia('2026-11-20', { sintomas: ['Espirro'] }),
      dia('2026-12-01', { sintomas: ['Vômito', 'Tosse'], apetite: 'reduzido' }),
      dia('2026-12-05', { apetite: 'normal' }),
      dia('2026-12-06', { sintomas: ['vômito'], apetite: 'reduzido' }),
      dia('2026-12-10', { sintomas: ['Vômito', 'Diarreia'], apetite: 'nao_comeu' }),
    ]
    expect(itens(base({ diario }), 'diario')).toEqual([
      'vômito: 2 dias; antes, 1 dia',
      'Diarreia: 1 dia; não aparecia antes',
      'Tosse: não anotado desde a consulta; antes, 1 dia',
      'Apetite: fora do habitual em 2 de 2 dias; antes, 1 de 2',
    ])
    expect(itens(base({ diario: diario.slice(3) }), 'diario')).toEqual(['vômito: 2 dias', 'Diarreia: 1 dia', 'Apetite: fora do habitual em 2 de 2 dias', 'Sem diário antes da consulta para comparar'])
    expect(itens(base({ diario: diario.slice(0, 3) }), 'diario')).toBeUndefined()
  })

  it('condições: episódios, médias e acompanhamento novo', () => {
    const d = base({
      condicoes: [
        { condicao: condicao('c1', 'epilepsia'), definicao: definicao('epilepsia'), registros: [reg('2026-12-08', {}), reg('2026-12-09', {})] },
        { condicao: condicao('c2', 'diabetes'), definicao: definicao('diabetes'), registros: [reg('2026-12-08', { glicemia: 200 }), reg('2026-12-01', { glicemia: 100 }), reg('2026-12-02', { glicemia: 120 })] },
        { condicao: condicao('c3', 'otite', { diagnosticada_em: '2026-12-06', criado_em: '2026-12-07T12:00:00Z' }), definicao: definicao('otite'), registros: [] },
      ],
    })
    const lista = itens(d, 'condicoes')!
    const { singular, plural } = definicao('epilepsia').registro
    expect(singular).not.toBe(plural)
    expect(lista).toContain(`${definicao('epilepsia').nome}: 2 ${plural}; antes, sem ${plural}`)
    expect(lista).toContain(`${definicao('diabetes').nome}: glicemia, média 200 mg/dL (1 registro); antes, 110 mg/dL (2 registros)`)
    expect(lista).toContain(`${definicao('otite').nome}: diagnóstico informado em 06/12/2026`)
    // Condição criada depois: não dá para dizer que antes não havia episódios.
    const nova = base({ condicoes: [{ condicao: condicao('c1', 'epilepsia', { criado_em: '2026-12-06T12:00:00Z' }), definicao: definicao('epilepsia'), registros: [reg('2026-12-08', {})] }] })
    expect(itens(nova, 'condicoes')).toContain(`${definicao('epilepsia').nome}: 1 ${singular}`)
  })

  it('tratamentos e vacinas', () => {
    const d = base({
      tratamentos: [
        remedio('Novo', { dose: '1 gota', inicio: '2026-12-06' }),
        remedio('Acabou', { fim: '2026-12-12' }),
        remedio('Parado', { ativo: false, dosesDadas: 2 }),
        remedio('Antigo', { ativo: false, fim: '2026-11-01' }),
        remedio('Igual', { dosesDadas: 9 }),
        remedio('Futuro', { inicio: '2027-01-01' }),
      ],
      vacinas: [{ nome: 'V4', aplicada_em: '2026-12-06', proxima_dose: null }, { nome: 'Raiva', aplicada_em: '2026-03-01', proxima_dose: null }],
    })
    expect(itens(d, 'tratamentos')).toEqual(['Começou Novo 1 gota em 06/12/2026', 'Terminou Acabou em 12/12/2026', 'Encerrou Parado, sem data anotada'])
    expect(itens(d, 'vacinas')).toEqual(['V4, aplicada em 06/12/2026'])
  })
})

describe('documento', () => {
  const d = base({ pesos: [{ peso: 4.5, medido_em: '2026-12-06' }, { peso: 4.2, medido_em: '2026-12-14' }], vacinas: [{ nome: 'V<4>', aplicada_em: '2026-12-06', proxima_dose: null }] })
  const consulta = { motivo: 'Retorno & exame', realizada_em: '2026-12-06', limitada: false }

  it('pré-consulta abre com as mudanças e escapa o texto', () => {
    const html = htmlRelatorio(d, null, { preConsulta: { consulta, mudancas: mudancasDesdeConsulta(d) } })
    expect(html).toContain('Relatório pré-consulta')
    expect(html.indexOf('O que mudou desde a última consulta')).toBeLessThan(html.indexOf('<h2>Peso</h2>'))
    expect(html).toContain('Última consulta: 06/12/2026, Retorno &amp; exame.')
    expect(html).toContain('<li>V&lt;4&gt;, aplicada em 06/12/2026</li>')
    expect(htmlRelatorio(base(), null, { preConsulta: { consulta, mudancas: [] } })).toContain('Nenhuma mudança nos registros deste período.')
  })

  it('tira as seções escolhidas, também das mudanças, e avisa; alergias ficam', () => {
    const html = htmlRelatorio(d, null, { ocultas: ['peso'], preConsulta: { consulta, mudancas: mudancasDesdeConsulta(d) } })
    expect(html).not.toContain('4,2 kg')
    expect(html).toContain('<h2>Vacinas</h2>')
    expect(html).toContain('Frango')
    expect(html).toContain('O tutor escolheu não incluir: Peso.')
    expect(htmlRelatorio(d)).not.toContain('não incluir')
    expect(relatorioTemDados(d, null, ['peso', 'vacinas'])).toBe(false)
    expect(relatorioTemDados(d, null, ['peso'])).toBe(true)
  })

  it('lê a escolha guardada sem confiar no conteúdo', () => {
    expect(lerOcultas('["peso","inventada","fotos"]')).toEqual(['fotos', 'peso'])
    expect(lerOcultas(null)).toEqual([])
    expect(lerOcultas('{quebrado')).toEqual([])
    expect(lerOcultas('{"a":1}')).toEqual([])
  })
})

describe('leitura em páginas', () => {
  it('busca até acabar e repassa o erro', async () => {
    const total = Array.from({ length: 2300 }, (_, i) => i)
    const pedidos: number[][] = []
    const lidas = await todasAsPaginas<number>(async (de, ate) => {
      pedidos.push([de, ate])
      return { data: total.slice(de, ate + 1), error: null }
    })
    expect(lidas).toEqual(total)
    expect(pedidos).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
    await expect(todasAsPaginas(async () => ({ data: null, error: { message: 'falhou' } }))).rejects.toThrow('falhou')
  })
})
