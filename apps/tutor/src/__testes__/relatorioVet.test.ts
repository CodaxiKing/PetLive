import { describe, expect, it } from 'vitest'
import { CATALOGO_EMBUTIDO } from '../saude/condicoesCatalogo'
import type { CondicaoPet, RegistroCondicao } from '../saude/condicoesRegras'
import { DIARIO_VAZIO, type RegistroDiario } from '../saude/diarioRegras'
import {
  AVISO_RELATORIO,
  distribuicaoDiario,
  estatisticas,
  frequenciaSintomas,
  htmlRelatorio,
  idadeTexto,
  inicioDoPeriodo,
  relatorioTemDados,
  type DadosRelatorio,
} from '../saude/relatorioVet'

const hoje = '2026-12-15'
const definicao = (tipo: string) => CATALOGO_EMBUTIDO.find((c) => c.tipo === tipo)!

const condicao = (id: string, tipo: string, extra: Partial<CondicaoPet> = {}): CondicaoPet => ({
  id,
  pet_id: 'p1',
  tipo,
  diagnosticada_em: '2026-01-10',
  veterinario: 'Dra. Ana',
  observacao: null,
  ativa: true,
  encerrada_em: null,
  criado_em: '2026-01-10T12:00:00Z',
  ...extra,
})

const reg = (condicaoId: string, dia: string, dados: RegistroCondicao['dados'], extra: Partial<RegistroCondicao> = {}): RegistroCondicao => ({
  id: `${condicaoId}-${dia}-${Math.random()}`,
  condicao_id: condicaoId,
  pet_id: 'p1',
  registrado_em: new Date(`${dia}T09:30:00`).toISOString(),
  dados,
  observacao: null,
  foto_path: null,
  ...extra,
})

const dia = (data: string, extra: Partial<RegistroDiario>): RegistroDiario => ({ ...DIARIO_VAZIO, id: data, pet_id: 'p1', data, ...extra })

const base = (extra: Partial<DadosRelatorio> = {}): DadosRelatorio => ({
  pet: { nome: 'Mia', especie: 'gato', raca: 'SRD', sexo: 'femea', nascimento: '2020-03-20', castrado: true, peso_atual: 4.2, alergias: null },
  tutor: 'Diego',
  hoje,
  dias: 30,
  condicoes: [],
  diario: [],
  tratamentos: [],
  pesos: [],
  vacinas: [],
  consultas: [],
  fotos: {},
  ...extra,
})

describe('relatório veterinário', () => {
  it('calcula o período e a idade', () => {
    expect(inicioDoPeriodo(hoje, 30)).toBe('2026-11-16')
    expect(idadeTexto('2020-03-20', hoje)).toBe('6 anos e 8 meses')
    expect(idadeTexto('2026-10-20', hoje)).toBe('1 mês')
    expect(idadeTexto('2025-12-15', hoje)).toBe('1 ano')
    expect(idadeTexto(null, hoje)).toBeNull()
    expect(idadeTexto('2027-01-01', hoje)).toBeNull()
  })

  it('relatório vazio avisa que não há registros e sempre traz o aviso', () => {
    const html = htmlRelatorio(base())
    expect(html).toContain('Nenhum registro no período escolhido.')
    expect(html).toContain(AVISO_RELATORIO)
    expect(html).toContain('Período: 16/11/2026 a 15/12/2026 (30 dias)')
    expect(html).toContain('Gato · SRD · Fêmea · Relatório de saúde')
    expect(html).not.toContain('<h2>')
    expect(relatorioTemDados(base())).toBe(false)
  })

  it('escapa o que o tutor digitou', () => {
    const html = htmlRelatorio(base({ pet: { ...base().pet, nome: '<script>x</script>', alergias: 'A & "B"' } }))
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;')
    expect(html).toContain('A &amp; &quot;B&quot;')
  })

  it('mostra a condição com estatística, registros do período e tratamento ligado', () => {
    const c = condicao('c1', 'diabetes')
    const dados = base({
      condicoes: [
        {
          condicao: c,
          definicao: definicao('diabetes'),
          registros: [reg('c1', '2026-12-14', { glicemia: 200, momento: 'jejum' }, { observacao: 'Comeu pouco' }), reg('c1', '2026-12-10', { glicemia: 100 }), reg('c1', '2026-08-01', { glicemia: 500 })],
        },
      ],
      tratamentos: [{ id: 't1', nome: 'Insulina', dose: '2 UI', frequencia: '2x ao dia', tipo: 'remedio', inicio: '2026-01-10', fim: null, ativo: true, condicao_id: 'c1', dosesDadas: 41 }],
    })
    const html = htmlRelatorio(dados)
    expect(html).toContain('<h2>Condições em acompanhamento</h2>')
    expect(html).toContain('Diagnóstico em 10/01/2026 · Acompanha: Dra. Ana')
    expect(html).toContain('2 medidas · mín. 100 mg/dL · máx. 200 mg/dL · média 150 mg/dL')
    expect(html).toContain('Glicemia 200 mg/dL · Momento da medição: em jejum')
    expect(html).toContain('Comeu pouco')
    expect(html).not.toContain('500 mg/dL')
    expect(html).toContain('Tratamentos ligados: Insulina 2 UI')
    expect(html).toContain('<h2>Remédios</h2>')
    expect(html).toContain('<td>41</td>')
    expect(html).not.toContain('<h2>Suplementos</h2>')
    expect(html).toContain('<svg')
    expect(relatorioTemDados(dados)).toBe(true)
  })

  it('relatório por condição traz só ela, com até 12 fotos e os tratamentos ligados', () => {
    const fotos = Array.from({ length: 14 }, (_, i) => `u/f${i}.jpg`)
    const dados = base({
      condicoes: [
        { condicao: condicao('c1', 'ocular'), definicao: definicao('ocular'), registros: fotos.map((f, i) => reg('c1', `2026-12-${String(i + 1).padStart(2, '0')}`, { olho: 'direito' }, { foto_path: f })) },
        { condicao: condicao('c2', 'epilepsia'), definicao: definicao('epilepsia'), registros: [reg('c2', '2026-12-01', { duracao: 2 })] },
      ],
      fotos: Object.fromEntries(fotos.map((f) => [f, `https://x.test/${f}?a=1&b=2`])),
      diario: [dia('2026-12-10', { apetite: 'normal' })],
      tratamentos: [
        { id: 't1', nome: 'Colírio', dose: '1 gota', frequencia: '3x ao dia', tipo: 'remedio', inicio: '2026-12-01', fim: null, ativo: true, condicao_id: 'c1', dosesDadas: 9 },
        { id: 't2', nome: 'Ômega 3', dose: '1 cápsula', frequencia: '1x ao dia', tipo: 'suplemento', inicio: '2026-12-01', fim: null, ativo: true, condicao_id: null, dosesDadas: 3 },
      ],
    })
    const html = htmlRelatorio(dados, 'c1')
    expect(html).toContain('Relatório de Doenças oculares')
    expect(html).not.toContain('Epilepsia')
    expect(html).not.toContain('Diário de saúde')
    expect(html).not.toContain('Ômega 3')
    expect(html).toContain('Colírio')
    expect(html.match(/<figure>/g)).toHaveLength(12)
    expect(html).toContain('a=1&amp;b=2')
    expect(htmlRelatorio(dados).match(/<figure>/g)).toHaveLength(3)
    expect(relatorioTemDados(dados, 'c9')).toBe(false)
  })

  it('condição encerrada sem registro no período fica de fora do relatório completo', () => {
    const dados = base({
      condicoes: [{ condicao: condicao('c1', 'otite', { ativa: false, encerrada_em: '2026-06-01' }), definicao: definicao('otite'), registros: [reg('c1', '2026-05-20', { coceira: 5 })] }],
    })
    expect(htmlRelatorio(dados)).not.toContain('Otite')
    expect(htmlRelatorio(dados, 'c1')).toContain('Acompanhamento encerrado em 01/06/2026')
  })

  it('resume o diário por contagem de dias, sem interpretar', () => {
    const registros = [
      dia('2026-12-10', { apetite: 'normal', coceira: 4, sintomas: ['Vômito'], observacao: 'Passeou menos' }),
      dia('2026-12-11', { apetite: 'reduzido', coceira: 8, sintomas: ['vômito', 'Tosse'] }),
      dia('2026-12-12', { apetite: 'normal', fezes: 'mole' }),
      dia('2026-09-01', { apetite: 'nao_comeu' }),
    ]
    expect(distribuicaoDiario(registros.slice(0, 3))).toEqual([
      { rotulo: 'Apetite', texto: 'normal 2 · reduzido 1' },
      { rotulo: 'Fezes', texto: 'mole 1' },
    ])
    expect(frequenciaSintomas(registros)).toEqual([
      { sintoma: 'Vômito', dias: 2 },
      { sintoma: 'Tosse', dias: 1 },
    ])
    const html = htmlRelatorio(base({ diario: registros }))
    expect(html).toContain('3 dias registrados em 30')
    expect(html).toContain('2 dias · média 6 · máx. 8')
    expect(html).toContain('Vômito (2 dias), Tosse (1 dia)')
    expect(html).toContain('Passeou menos')
    expect(html).not.toContain('não comeu')
  })

  it('lista tratamentos em uso no período, peso com variação, vacinas e consultas', () => {
    const html = htmlRelatorio(
      base({
        tratamentos: [
          { id: 't1', nome: 'Ômega 3', dose: '1 cápsula', frequencia: '1x ao dia', tipo: 'suplemento', inicio: '2026-10-01', fim: null, ativo: true, condicao_id: null, dosesDadas: 28 },
          { id: 't2', nome: 'Antigo', dose: null, frequencia: null, tipo: 'remedio', inicio: '2026-01-01', fim: '2026-02-01', ativo: false, condicao_id: null, dosesDadas: 0 },
          { id: 't3', nome: 'Futuro', dose: null, frequencia: null, tipo: 'remedio', inicio: '2027-01-01', fim: null, ativo: true, condicao_id: null, dosesDadas: 0 },
        ],
        pesos: [
          { peso: 4.5, medido_em: '2026-11-20' },
          { peso: 4.2, medido_em: '2026-12-12' },
          { peso: 9, medido_em: '2026-01-01' },
        ],
        vacinas: [{ nome: 'V4', aplicada_em: '2026-03-01', proxima_dose: '2027-03-01' }],
        consultas: [
          { motivo: 'Retorno', realizada_em: '2026-12-01', local: 'Clínica', veterinario: 'Dra. Ana', observacao: null },
          { motivo: 'Check-up', realizada_em: '2026-12-20', local: null, veterinario: null, observacao: null },
          { motivo: 'Velha', realizada_em: '2026-01-05', local: null, veterinario: null, observacao: null },
        ],
      }),
    )
    expect(html).toContain('<h2>Suplementos</h2>')
    expect(html).not.toContain('<h2>Remédios</h2>')
    expect(html).not.toContain('Antigo')
    expect(html).not.toContain('Futuro')
    expect(html).toContain('2 pesagens no período. Do primeiro ao último registro: -0,3 kg.')
    expect(html).not.toContain('9 kg')
    expect(html).toContain('<td>V4</td><td>01/03/2026</td><td>01/03/2027</td>')
    expect(html).toContain('Dra. Ana · Clínica')
    expect(html).toContain('20/12/2026 (agendada)')
    expect(html).not.toContain('Velha')
  })

  it('estatística ignora campos sem número', () => {
    expect(estatisticas([reg('c', hoje, { momento: 'jejum' })], 'glicemia')).toBeNull()
    expect(estatisticas([reg('c', hoje, { glicemia: 90 }), reg('c', hoje, { glicemia: 110 })], 'glicemia')).toEqual({ min: 90, max: 110, media: 100, total: 2 })
  })
})

describe('dossiê do veterinário', () => {
  const doc = { titulo: 'Hemograma <1>', tipo: 'Exame', data: '2026-11-02', pdf: false, url: 'https://x.test/a.jpg?a=1&b=2', imagem: true }
  it('traz os exames com foto, os PDFs como link e o que ficou sem link', () => {
    const html = htmlRelatorio(base({ dias: 365 }), null, { documentos: [doc, { ...doc, titulo: 'Laudo', pdf: true, imagem: false }, { ...doc, titulo: 'Receita', url: null, imagem: false }] })
    expect(html).toContain('Dossiê do veterinário')
    expect(html).toContain('Hemograma &lt;1&gt;')
    expect(html.match(/<figure class="exame">/g)).toHaveLength(1)
    expect(html).toContain('Abrir PDF')
    expect(html).toContain('Peça ao tutor')
    expect(html).toContain('a=1&amp;b=2')
    expect(html).toContain('7 dias')
  })
  it('o relatório comum continua sem a seção de documentos', () => {
    expect(htmlRelatorio(base())).not.toContain('Exames e documentos')
    expect(htmlRelatorio(base())).toContain('Relatório de saúde')
  })
})
