import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CATALOGO_EMBUTIDO, TIPOS_CONDICAO, type Condicao } from '../saude/condicoesCatalogo'
import {
  camposDeGrafico,
  conferirCondicao,
  juntarCatalogo,
  lerNumeroCampo,
  limparDados,
  linhasDoRegistro,
  registroPedeAtencao,
  resumoCondicao,
  serieCampo,
  serieEpisodios,
  tempoDesde,
  tomEscala,
  validarRegistro,
  type RegistroCondicao,
} from '../saude/condicoesRegras'

const condicao = (tipo: string): Condicao => {
  const c = CATALOGO_EMBUTIDO.find((x) => x.tipo === tipo)
  if (!c) throw new Error(tipo)
  return c
}

/** Registro ao meio-dia local do dia dado. */
const reg = (dia: string, dados: RegistroCondicao['dados']): RegistroCondicao => ({
  id: `${dia}-${Math.random()}`,
  condicao_id: 'c1',
  pet_id: 'p1',
  registrado_em: new Date(`${dia}T12:00:00`).toISOString(),
  dados,
  observacao: null,
  foto_path: null,
})

describe('catálogo de condições', () => {
  it('traz as 14 condições, sem tipo repetido', () => {
    expect(TIPOS_CONDICAO).toHaveLength(14)
    expect(new Set(TIPOS_CONDICAO).size).toBe(14)
  })

  it('cada condição embutida passa na própria conferência e volta igual', () => {
    for (const c of CATALOGO_EMBUTIDO) {
      expect(conferirCondicao(JSON.parse(JSON.stringify(c))), c.tipo).toEqual(c)
    }
  })

  it('toda condição tem gráfico, é de episódios ou é acompanhada por fotos (ocular)', () => {
    for (const c of CATALOGO_EMBUTIDO) {
      expect(camposDeGrafico(c).length > 0 || c.episodio || c.tipo === 'ocular', c.tipo).toBe(true)
    }
  })

  it('a migração semeia o mesmo catálogo do app', () => {
    const sql = readFileSync(new URL('../../../../supabase/migrations/20270118000000_condicoes_saude.sql', import.meta.url), 'utf8')
    // A migração dos sintomas troca os campos de otite e de olhos.
    const troca = readFileSync(new URL('../../../../supabase/migrations/20270126000000_minha_saude_alergias_lembretes.sql', import.meta.url), 'utf8')
    const novos = JSON.parse(troca.split('$sintomas$')[1] ?? '[]') as { tipo: string; campos: unknown }[]
    expect(novos.map((n) => n.tipo)).toEqual(['otite', 'ocular'])
    const catalogo = (JSON.parse(sql.split('$catalogo$')[1] ?? '[]') as { tipo: string }[]).map((c) => ({ ...c, ...novos.find((n) => n.tipo === c.tipo) }))
    expect(catalogo).toEqual(CATALOGO_EMBUTIDO)
  })

  it('recusa linha malformada do servidor', () => {
    const boa = JSON.parse(JSON.stringify(condicao('diabetes')))
    expect(conferirCondicao({ ...boa, campos: [] })).toBeNull()
    expect(conferirCondicao({ ...boa, campos: [{ chave: 'x', rotulo: 'X', tipo: 'inventado' }] })).toBeNull()
    expect(conferirCondicao({ ...boa, campos: [...boa.campos, boa.campos[0]] })).toBeNull()
    expect(conferirCondicao({ ...boa, nome: '' })).toBeNull()
    expect(conferirCondicao(null)).toBeNull()
  })

  it('usa a versão do servidor quando válida e ignora tipo desconhecido', () => {
    const remota = { ...JSON.parse(JSON.stringify(condicao('otite'))), nome: 'Otite (ouvido)' }
    const nova = { ...remota, tipo: 'inventada' }
    const junto = juntarCatalogo(CATALOGO_EMBUTIDO, [remota, nova, { tipo: 'diabetes' }])
    expect(junto).toHaveLength(14)
    expect(junto.find((c) => c.tipo === 'otite')?.nome).toBe('Otite (ouvido)')
    expect(junto.find((c) => c.tipo === 'diabetes')).toEqual(condicao('diabetes'))
  })
})

describe('dados do registro', () => {
  const diabetes = condicao('diabetes')
  const glicemia = diabetes.campos[0] as Extract<Condicao['campos'][number], { tipo: 'numero' }>

  it('lê número com vírgula e respeita casas e limites', () => {
    expect(lerNumeroCampo(glicemia, ' 180 ')).toBe(180)
    expect(lerNumeroCampo(glicemia, '')).toBeNull()
    expect(lerNumeroCampo(glicemia, '180,5')).toBeUndefined()
    expect(lerNumeroCampo(glicemia, '5')).toBeUndefined()
    expect(lerNumeroCampo(glicemia, 'abc')).toBeUndefined()
    const insulina = diabetes.campos[2] as typeof glicemia
    expect(lerNumeroCampo(insulina, '2,5')).toBe(2.5)
  })

  it('limpa o que não é do catálogo ou está fora da faixa', () => {
    const limpo = limparDados(diabetes, { glicemia: 180, momento: 'jejum', insulina: 500, agua: 'inventado', outro: 1 })
    expect(limpo).toEqual({ glicemia: 180, momento: 'jejum' })
  })

  it('mantém multi na ordem do catálogo e texto aparado', () => {
    const limpo = limparDados(condicao('alergias'), { sintomas: ['vomito', 'coceira', 'x'], desencadeador: '  grama   molhada ', intensidade: 7.5 })
    expect(limpo).toEqual({ sintomas: ['coceira', 'vomito'], desencadeador: 'grama molhada' })
  })

  it('não salva registro vazio, mas aceita só anotação ou só foto', () => {
    expect(validarRegistro({}, null, false)).toMatch(/pelo menos um/)
    expect(validarRegistro({}, 'Ficou quieto', false)).toBeNull()
    expect(validarRegistro({}, null, true)).toBeNull()
    expect(validarRegistro({ glicemia: 100 }, 'x'.repeat(501), false)).toMatch(/500/)
  })

  it('resume o registro em linhas legíveis', () => {
    expect(linhasDoRegistro(diabetes, { glicemia: 182, momento: 'jejum', insulina: 2.5 })).toEqual(['Glicemia 182 mg/dL', 'Momento da medição: em jejum', 'Insulina aplicada 2,5 UI'])
    expect(linhasDoRegistro(condicao('urinaria'), { sangue: true, esforco: false })).toEqual(['Esforço ou dor para urinar: não', 'Sangue na urina: sim'])
  })

  it('marca atenção por opção, sim/não e nota conforme o sentido', () => {
    expect(registroPedeAtencao(condicao('urinaria'), { sangue: true })).toBe(true)
    expect(registroPedeAtencao(condicao('urinaria'), { sangue: false, frequencia: 4 })).toBe(false)
    expect(registroPedeAtencao(condicao('artrite_artrose'), { mobilidade: 2 })).toBe(true)
    expect(registroPedeAtencao(condicao('artrite_artrose'), { mobilidade: 9, dor: 1 })).toBe(false)
    expect(registroPedeAtencao(condicao('otite'), { limpeza: true })).toBe(false)
    expect(tomEscala(8, true)).toBe('atencao')
    expect(tomEscala(8, false)).toBe('bom')
    expect(tomEscala(5, true)).toBe('neutro')
  })
})

describe('séries e resumo', () => {
  const hoje = '2026-12-15'

  it('faz a média do dia e escala medidas pela faixa do período', () => {
    const diabetes = condicao('diabetes')
    const [glicemia] = camposDeGrafico(diabetes)
    const serie = serieCampo([reg('2026-12-13', { glicemia: 100 }), reg('2026-12-15', { glicemia: 200 }), reg('2026-12-15', { glicemia: 300 }), reg('2026-12-01', { glicemia: 900 })], glicemia!, hoje, 7)
    expect(serie).toHaveLength(7)
    expect(serie[4]).toMatchObject({ data: '2026-12-13', rotulo: '100 mg/dL' })
    expect(serie[4]!.nivel).toBeCloseTo(0.2)
    expect(serie[5]).toEqual({ data: '2026-12-14', nivel: null, tom: null, rotulo: null })
    expect(serie[6]).toMatchObject({ rotulo: '250 mg/dL', nivel: 1, tom: 'neutro' })
  })

  it('período sem medida não quebra e medida única fica no meio', () => {
    const [peso] = camposDeGrafico(condicao('obesidade'))
    expect(serieCampo([], peso!, hoje, 7).every((p) => p.nivel == null)).toBe(true)
    expect(serieCampo([reg(hoje, { peso: 12.4 })], peso!, hoje, 7)[6]).toMatchObject({ nivel: 0.6, rotulo: '12,4 kg' })
  })

  it('nota usa a escala fixa e o tom do sentido', () => {
    const [mobilidade] = camposDeGrafico(condicao('displasia'))
    const ponto = serieCampo([reg(hoje, { mobilidade: 2 })], mobilidade!, hoje, 7)[6]
    expect(ponto).toMatchObject({ nivel: 0.2, tom: 'atencao', rotulo: '2/10' })
  })

  it('conta episódios por dia', () => {
    const epilepsia = condicao('epilepsia')
    const serie = serieEpisodios([reg(hoje, {}), reg(hoje, {}), reg('2026-12-12', {})], epilepsia, hoje, 7)
    expect(serie[6]).toMatchObject({ nivel: 1, rotulo: '2 crises' })
    expect(serie[3]).toMatchObject({ nivel: 0.5, rotulo: '1 crise' })
    expect(serie[5]!.nivel).toBeNull()
  })

  it('resume o período com concordância', () => {
    const epilepsia = condicao('epilepsia')
    expect(resumoCondicao([reg('2026-12-10', {}), reg('2026-11-30', {}), reg('2026-10-01', {})], epilepsia, hoje, 30)).toEqual({
      noPeriodo: 2,
      diasDesdeUltimo: 5,
      texto: '2 crises em 30 dias · última há 5 dias',
    })
    expect(resumoCondicao([], epilepsia, hoje, 30).texto).toBe('Sem crises em 30 dias')
    expect(resumoCondicao([reg(hoje, {})], condicao('diabetes'), hoje, 30).texto).toBe('1 registro em 30 dias · último hoje')
    expect(resumoCondicao([reg('2026-12-14', {})], condicao('ansiedade_separacao'), hoje, 7).texto).toBe('1 episódio em 7 dias · último ontem')
  })

  it('diz há quanto tempo foi o diagnóstico', () => {
    expect(tempoDesde(null, hoje)).toBeNull()
    expect(tempoDesde('2026-12-15', hoje)).toBe('Hoje')
    expect(tempoDesde('2026-12-03', hoje)).toBe('Há 12 dias')
    expect(tempoDesde('2026-09-15', hoje)).toBe('Há 2 meses')
    expect(tempoDesde('2024-06-01', hoje)).toBe('Há 2 anos')
    expect(tempoDesde('2027-01-01', hoje)).toBeNull()
  })
})
