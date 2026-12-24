/**
 * Relatório veterinário: junta o que o tutor registrou no período (condições,
 * diário, remédios, suplementos, peso, vacinas e consultas) em um HTML que
 * vira PDF. O relatório só organiza os registros: não traz diagnóstico,
 * interpretação nem sugestão. Arquivo sem Supabase nem React Native.
 */
import type { Condicao } from './condicoesCatalogo'
import {
  camposDeGrafico,
  diaDoInstante,
  formatarNumero,
  linhasDoRegistro,
  resumoCondicao,
  serieCampo,
  serieEpisodios,
  type CondicaoPet,
  type RegistroCondicao,
} from './condicoesRegras'
import { INDICADORES, somarDiasIso, type PontoSerie, type RegistroDiario } from './diarioRegras'

export const PERIODOS_RELATORIO = [
  { rotulo: '30 dias', dias: 30 },
  { rotulo: '90 dias', dias: 90 },
  { rotulo: '6 meses', dias: 180 },
] as const

/** Seções que dá para tirar do relatório. Os dados do pet e as alergias vão sempre. */
export const SECOES_RELATORIO = [
  { chave: 'condicoes', rotulo: 'Condições em acompanhamento' },
  { chave: 'fotos', rotulo: 'Fotos das condições' },
  { chave: 'diario', rotulo: 'Diário de saúde' },
  { chave: 'tratamentos', rotulo: 'Remédios e suplementos' },
  { chave: 'peso', rotulo: 'Peso' },
  { chave: 'vacinas', rotulo: 'Vacinas' },
  { chave: 'consultas', rotulo: 'Consultas' },
] as const
export type SecaoRelatorio = (typeof SECOES_RELATORIO)[number]['chave']

/** Lê a escolha guardada no aparelho; o que não reconhece fica de fora. */
export function lerOcultas(bruto: string | null): SecaoRelatorio[] {
  try {
    const lista: unknown = JSON.parse(bruto ?? '[]')
    return Array.isArray(lista) ? SECOES_RELATORIO.map((s) => s.chave).filter((c) => lista.includes(c)) : []
  } catch {
    return []
  }
}

export type ConsultaAnterior = {
  motivo: string
  /** 'YYYY-MM-DD'. */
  realizada_em: string
  /** A consulta é mais antiga que o máximo: o relatório não chega até ela. */
  limitada: boolean
}

/** O que mudou em uma parte dos registros (ver preConsulta.ts). */
export type GrupoMudanca = { secao: SecaoRelatorio; titulo: string; itens: string[] }

/** O dossiê cobre um ano, com os exames junto. */
export const DIAS_DOSSIE = 365
/** Dias que os links dos arquivos do dossiê continuam abrindo. */
export const DIAS_LINK_DOSSIE = 7

export type DocumentoRelatorio = {
  titulo: string
  tipo: string
  /** 'YYYY-MM-DD'. */
  data: string
  pdf: boolean
  /** Link temporário; null quando não deu para gerar. */
  url: string | null
  /** Foto que entra inteira no PDF. */
  imagem: boolean
}

export type OpcoesRelatorio = {
  /** Dossiê do veterinário (Premium): exames e documentos no fim. */
  documentos?: DocumentoRelatorio[] | null
  /** Seções que o tutor tirou; o PDF diz quais foram. */
  ocultas?: SecaoRelatorio[]
  /** Pré-consulta: as mudanças vão no começo do documento. */
  preConsulta?: { consulta: ConsultaAnterior; mudancas: GrupoMudanca[] } | null
}

export type PetRelatorio = {
  nome: string
  especie: string | null
  raca: string | null
  sexo: string | null
  /** 'YYYY-MM-DD'. */
  nascimento: string | null
  castrado: boolean | null
  peso_atual: number | string | null
  alergias: string | null
}

export type TratamentoRelatorio = {
  id: string
  nome: string
  dose: string | null
  frequencia: string | null
  tipo: 'remedio' | 'suplemento'
  inicio: string
  fim: string | null
  ativo: boolean
  condicao_id: string | null
  /** Doses que o tutor marcou como dadas no período. */
  dosesDadas: number
}

export type CondicaoRelatorio = { condicao: CondicaoPet; definicao: Condicao; registros: RegistroCondicao[] }

export type DadosRelatorio = {
  pet: PetRelatorio
  tutor: string | null
  /** 'YYYY-MM-DD' local. */
  hoje: string
  dias: number
  condicoes: CondicaoRelatorio[]
  diario: RegistroDiario[]
  tratamentos: TratamentoRelatorio[]
  pesos: { peso: number; medido_em: string }[]
  vacinas: { nome: string; aplicada_em: string | null; proxima_dose: string | null }[]
  consultas: { motivo: string; realizada_em: string; local: string | null; veterinario: string | null; observacao: string | null }[]
  /** Endereço de cada foto, por caminho no storage. */
  fotos: Record<string, string>
}

export const AVISO_RELATORIO =
  'Relatório gerado pelo PetLive com dados registrados pelo tutor. Não contém diagnóstico, interpretação nem recomendação de tratamento.'

const e = (texto: string | null | undefined): string =>
  String(texto ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** 'YYYY-MM-DD' -> 'DD/MM/AAAA'. */
const data = (iso: string | null | undefined): string => {
  if (!iso) return '—'
  const [a, m, d] = iso.slice(0, 10).split('-')
  return a && m && d ? `${d}/${m}/${a}` : '—'
}
const p2 = (n: number) => String(n).padStart(2, '0')
const dataHora = (iso: string): string => {
  const d = new Date(iso)
  return `${data(diaDoInstante(iso))} ${p2(d.getHours())}:${p2(d.getMinutes())}`
}

/** Idade em texto a partir do nascimento; null sem data. */
export function idadeTexto(nascimento: string | null, hoje: string): string | null {
  if (!nascimento) return null
  const [an, mn, dn] = nascimento.split('-').map(Number)
  const [ah, mh, dh] = hoje.split('-').map(Number)
  if (!an || !mn || !dn || !ah || !mh || !dh) return null
  let meses = (ah - an) * 12 + (mh - mn) - (dh < dn ? 1 : 0)
  if (meses < 0) return null
  if (meses < 12) return `${meses} ${meses === 1 ? 'mês' : 'meses'}`
  const anos = Math.floor(meses / 12)
  meses %= 12
  return `${anos} ${anos === 1 ? 'ano' : 'anos'}${meses ? ` e ${meses} ${meses === 1 ? 'mês' : 'meses'}` : ''}`
}

/** Primeiro dia do período ('YYYY-MM-DD'). */
export const inicioDoPeriodo = (hoje: string, dias: number) => somarDiasIso(hoje, -(dias - 1))

const COR = { bom: '#2E9E6B', neutro: '#6F7C8F', atencao: '#D9822B' } as const

/** Barras por dia em SVG (uma por dia do período). */
function grafico(serie: PontoSerie[]): string {
  const largura = 520
  const altura = 56
  const passo = largura / serie.length
  const barras = serie
    .map((p, i) => {
      if (p.nivel == null) return `<rect x="${(i * passo).toFixed(1)}" y="${altura - 1}" width="${Math.max(passo - 1, 0.6).toFixed(1)}" height="1" fill="#D5DBE4"/>`
      const h = Math.max(p.nivel * altura, 2)
      return `<rect x="${(i * passo).toFixed(1)}" y="${(altura - h).toFixed(1)}" width="${Math.max(passo - 1, 0.6).toFixed(1)}" height="${h.toFixed(1)}" fill="${COR[p.tom ?? 'neutro']}"/>`
    })
    .join('')
  return `<svg viewBox="0 0 ${largura} ${altura}" width="100%" height="${altura}" preserveAspectRatio="none" role="img">${barras}</svg>`
}

/** Mínimo, máximo e média de um campo numérico no período; null sem valores. */
export function estatisticas(registros: RegistroCondicao[], chave: string): { min: number; max: number; media: number; total: number } | null {
  const valores = registros.flatMap((r) => (typeof r.dados[chave] === 'number' ? [r.dados[chave] as number] : []))
  if (valores.length === 0) return null
  return { min: Math.min(...valores), max: Math.max(...valores), media: valores.reduce((s, v) => s + v, 0) / valores.length, total: valores.length }
}

function secaoCondicao(c: CondicaoRelatorio, d: DadosRelatorio, desde: string, limiteFotos: number): string {
  const { condicao, definicao } = c
  const noPeriodo = c.registros.filter((r) => diaDoInstante(r.registrado_em) >= desde && diaDoInstante(r.registrado_em) <= d.hoje)
  const cabecalho = [
    condicao.diagnosticada_em ? `Diagnóstico em ${data(condicao.diagnosticada_em)}` : null,
    condicao.veterinario ? `Acompanha: ${condicao.veterinario}` : null,
    condicao.ativa ? null : `Acompanhamento encerrado${condicao.encerrada_em ? ` em ${data(condicao.encerrada_em)}` : ''}`,
  ].filter(Boolean)

  const graficos: string[] = []
  if (noPeriodo.length > 0) {
    if (definicao.episodio) {
      graficos.push(`<div class="grafico"><div class="rotulo">${e(definicao.registro.plural.charAt(0).toLocaleUpperCase('pt-BR') + definicao.registro.plural.slice(1))} por dia</div>${grafico(serieEpisodios(noPeriodo, definicao, d.hoje, d.dias))}</div>`)
    }
    for (const campo of camposDeGrafico(definicao)) {
      const est = estatisticas(noPeriodo, campo.chave)
      if (!est) continue
      const unidade = campo.tipo === 'numero' ? ` ${campo.unidade}` : '/10'
      const faixa = `${est.total} ${est.total === 1 ? 'medida' : 'medidas'} · mín. ${formatarNumero(est.min)}${unidade} · máx. ${formatarNumero(est.max)}${unidade} · média ${formatarNumero(est.media)}${unidade}`
      graficos.push(`<div class="grafico"><div class="rotulo">${e(campo.rotulo)} <span>${e(faixa)}</span></div>${grafico(serieCampo(noPeriodo, campo, d.hoje, d.dias))}</div>`)
    }
  }

  const ligados = d.tratamentos.filter((t) => t.condicao_id === condicao.id)
  const linhas = noPeriodo
    .map((r) => `<tr><td class="quando">${e(dataHora(r.registrado_em))}</td><td>${e(linhasDoRegistro(definicao, r.dados).join(' · ')) || '—'}</td><td>${e(r.observacao) || ''}</td></tr>`)
    .join('')
  const fotos = noPeriodo
    .filter((r) => r.foto_path && d.fotos[r.foto_path])
    .slice(0, limiteFotos)
    .reverse()
    .map((r) => `<figure><img src="${e(d.fotos[r.foto_path as string])}" alt=""><figcaption>${e(data(diaDoInstante(r.registrado_em)))}</figcaption></figure>`)
    .join('')

  return `<section class="condicao"><h3>${e(definicao.nome)}</h3>
    ${cabecalho.length ? `<p class="sub">${e(cabecalho.join(' · '))}</p>` : ''}
    ${condicao.observacao ? `<p class="sub">Orientações anotadas: ${e(condicao.observacao)}</p>` : ''}
    <p><strong>${e(resumoCondicao(c.registros, definicao, d.hoje, d.dias).texto)}</strong></p>
    ${graficos.join('')}
    ${ligados.length ? `<p class="sub">Tratamentos ligados: ${e(ligados.map((t) => [t.nome, t.dose].filter(Boolean).join(' ')).join('; '))}</p>` : ''}
    ${linhas ? `<table><thead><tr><th>Quando</th><th>Registro</th><th>Anotação</th></tr></thead><tbody>${linhas}</tbody></table>` : `<p class="sub">Sem ${e(definicao.registro.plural)} no período.</p>`}
    ${fotos ? `<div class="fotos">${fotos}</div>` : ''}
  </section>`
}

/** Contagem das opções marcadas de cada indicador do diário. */
export function distribuicaoDiario(registros: RegistroDiario[]): { rotulo: string; texto: string }[] {
  return INDICADORES.flatMap((indicador) => {
    const partes = indicador.opcoes.flatMap((o) => {
      const total = registros.filter((r) => r[indicador.chave] === o.valor).length
      return total > 0 ? [`${o.rotulo.toLocaleLowerCase('pt-BR')} ${total}`] : []
    })
    return partes.length ? [{ rotulo: indicador.rotulo, texto: partes.join(' · ') }] : []
  })
}

/** Sintomas do período com o número de dias em que apareceram, do mais frequente ao menos. */
export function frequenciaSintomas(registros: RegistroDiario[]): { sintoma: string; dias: number }[] {
  const contagem = new Map<string, { sintoma: string; dias: number }>()
  for (const r of registros) {
    for (const s of r.sintomas) {
      const chave = s.toLocaleLowerCase('pt-BR')
      const atual = contagem.get(chave)
      if (atual) atual.dias++
      else contagem.set(chave, { sintoma: s, dias: 1 })
    }
  }
  return [...contagem.values()].sort((a, b) => b.dias - a.dias || a.sintoma.localeCompare(b.sintoma, 'pt-BR'))
}

function secaoDiario(d: DadosRelatorio, desde: string): string {
  const registros = d.diario.filter((r) => r.data >= desde && r.data <= d.hoje).sort((a, b) => a.data.localeCompare(b.data))
  if (registros.length === 0) return ''
  const linhas = distribuicaoDiario(registros).map((l) => `<div class="linha"><span>${e(l.rotulo)}</span><strong>${e(l.texto)}</strong></div>`)
  const coceiras = registros.flatMap((r) => (r.coceira == null ? [] : [r.coceira]))
  if (coceiras.length) {
    const media = coceiras.reduce((s, v) => s + v, 0) / coceiras.length
    linhas.push(`<div class="linha"><span>Coceira (0 a 10)</span><strong>${coceiras.length} ${coceiras.length === 1 ? 'dia' : 'dias'} · média ${formatarNumero(media)} · máx. ${Math.max(...coceiras)}</strong></div>`)
  }
  const sintomas = frequenciaSintomas(registros)
  const anotacoes = registros.filter((r) => r.observacao?.trim()).slice(-20)
  return `<h2>Diário de saúde</h2>
    <p class="sub">${registros.length} ${registros.length === 1 ? 'dia registrado' : 'dias registrados'} em ${d.dias}. Os números são dias em que cada opção foi marcada.</p>
    <div class="grid">${linhas.join('')}</div>
    ${sintomas.length ? `<p><strong>Sintomas anotados:</strong> ${e(sintomas.map((s) => `${s.sintoma} (${s.dias} ${s.dias === 1 ? 'dia' : 'dias'})`).join(', '))}</p>` : ''}
    ${anotacoes.length ? `<table><thead><tr><th>Dia</th><th>Anotação</th></tr></thead><tbody>${anotacoes.map((r) => `<tr><td class="quando">${e(data(r.data))}</td><td>${e(r.observacao)}</td></tr>`).join('')}</tbody></table>` : ''}`
}

function secaoTratamentos(d: DadosRelatorio, desde: string): string {
  // Entra o que esteve em uso em algum dia do período.
  const lista = d.tratamentos.filter((t) => t.inicio <= d.hoje && (t.fim ? t.fim >= desde : t.ativo))
  const tabela = (titulo: string, itens: TratamentoRelatorio[]) =>
    itens.length === 0
      ? ''
      : `<h2>${titulo}</h2><table><thead><tr><th>Nome</th><th>Dose</th><th>Frequência</th><th>Uso</th><th>Doses marcadas no período</th></tr></thead><tbody>${itens
          .map((t) => `<tr><td>${e(t.nome)}</td><td>${e(t.dose) || '—'}</td><td>${e(t.frequencia) || '—'}</td><td>${e(`desde ${data(t.inicio)}${t.fim ? ` até ${data(t.fim)}` : t.ativo ? '' : ' (encerrado)'}`)}</td><td>${t.dosesDadas}</td></tr>`)
          .join('')}</tbody></table>`
  return tabela('Remédios', lista.filter((t) => t.tipo === 'remedio')) + tabela('Suplementos', lista.filter((t) => t.tipo === 'suplemento'))
}

function secaoPeso(d: DadosRelatorio, desde: string): string {
  const pesos = d.pesos.filter((p) => p.medido_em >= desde && p.medido_em <= d.hoje).sort((a, b) => a.medido_em.localeCompare(b.medido_em))
  if (pesos.length === 0) return ''
  const primeiro = pesos[0]!
  const ultimo = pesos[pesos.length - 1]!
  const diferenca = ultimo.peso - primeiro.peso
  const variacao = pesos.length > 1 ? ` Do primeiro ao último registro: ${diferenca > 0 ? '+' : ''}${formatarNumero(diferenca)} kg.` : ''
  return `<h2>Peso</h2><p class="sub">${pesos.length} ${pesos.length === 1 ? 'pesagem' : 'pesagens'} no período.${variacao}</p>
    <table><thead><tr><th>Dia</th><th>Peso</th></tr></thead><tbody>${pesos.slice(-24).map((p) => `<tr><td class="quando">${e(data(p.medido_em))}</td><td>${formatarNumero(p.peso)} kg</td></tr>`).join('')}</tbody></table>`
}

function secaoVacinas(d: DadosRelatorio): string {
  if (d.vacinas.length === 0) return ''
  return `<h2>Vacinas</h2><table><thead><tr><th>Vacina</th><th>Aplicada</th><th>Próxima dose</th></tr></thead><tbody>${d.vacinas
    .map((v) => `<tr><td>${e(v.nome)}</td><td>${e(data(v.aplicada_em))}</td><td>${e(data(v.proxima_dose))}</td></tr>`)
    .join('')}</tbody></table>`
}

function secaoConsultas(d: DadosRelatorio, desde: string): string {
  const consultas = d.consultas.filter((c) => c.realizada_em.slice(0, 10) >= desde).sort((a, b) => a.realizada_em.localeCompare(b.realizada_em))
  if (consultas.length === 0) return ''
  return `<h2>Consultas</h2><table><thead><tr><th>Dia</th><th>Motivo</th><th>Veterinário e local</th><th>Anotação</th></tr></thead><tbody>${consultas
    .map((c) => `<tr><td class="quando">${e(data(c.realizada_em))}${c.realizada_em.slice(0, 10) > d.hoje ? ' (agendada)' : ''}</td><td>${e(c.motivo)}</td><td>${e([c.veterinario, c.local].filter(Boolean).join(' · ')) || '—'}</td><td>${e(c.observacao) || ''}</td></tr>`)
    .join('')}</tbody></table>`
}

function secaoDocumentos(documentos: DocumentoRelatorio[]): string {
  if (documentos.length === 0) return ''
  const comLink = documentos.some((d) => d.url)
  const linhas = documentos
    .map((d) => `<tr><td class="quando">${e(data(d.data))}</td><td>${e(d.titulo)}</td><td>${e(d.tipo)}</td><td>${d.url ? `<a href="${e(d.url)}">Abrir ${d.pdf ? 'PDF' : 'foto'}</a>` : 'Peça ao tutor'}</td></tr>`)
    .join('')
  const imagens = documentos
    .filter((d) => d.imagem && d.url)
    .map((d) => `<figure class="exame"><figcaption>${e(d.titulo)} · ${e(d.tipo)} · ${e(data(d.data))}</figcaption><img src="${e(d.url)}" alt=""></figure>`)
    .join('')
  return `<h2>Exames e documentos</h2>${comLink ? `<p class="sub">Os links abrem por ${DIAS_LINK_DOSSIE} dias a partir da geração deste documento.</p>` : ''}
    <table><thead><tr><th>Dia</th><th>Documento</th><th>Tipo</th><th>Arquivo</th></tr></thead><tbody>${linhas}</tbody></table>${imagens}`
}

/** Uma frase sobre com o que as mudanças são comparadas. */
export function textoComparacaoConsulta(c: ConsultaAnterior, dias: number): string {
  const quando = `Última consulta: ${data(c.realizada_em)}, ${c.motivo}.`
  const antes = `${dias} ${dias === 1 ? 'dia anterior' : 'dias anteriores'}`
  return c.limitada
    ? `${quando} Como faz mais de ${dias} dias, o relatório cobre os últimos ${dias} dias e compara com os ${antes}.`
    : `${quando} "Antes" é o período de mesmo tamanho até a véspera dela (${antes}).`
}

function secaoMudancas(consulta: ConsultaAnterior, grupos: GrupoMudanca[], dias: number): string {
  return `<h2>O que mudou desde a última consulta</h2><p class="sub">${e(textoComparacaoConsulta(consulta, dias))}</p>${
    grupos.length
      ? grupos.map((g) => `<p><strong>${e(g.titulo)}</strong></p><ul>${g.itens.map((i) => `<li>${e(i)}</li>`).join('')}</ul>`).join('')
      : '<p>Nenhuma mudança nos registros deste período.</p>'
  }`
}

const ESTILO = `*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#202630;margin:28px;font-size:11.5px;line-height:1.45}
header{border-bottom:3px solid #9ad6f8;padding-bottom:14px;margin-bottom:8px}h1{font-size:24px;margin:0 0 4px}
h2{font-size:15px;margin:22px 0 8px;color:#1A5577;page-break-after:avoid}h3{font-size:14px;margin:0 0 4px}
p{margin:6px 0}ul{margin:2px 0 8px;padding-left:18px}.sub{color:#566070}.grid{display:grid;grid-template-columns:1fr 1fr;gap:0 20px}
.linha{padding:6px 0;border-bottom:1px solid #e1e6ee;display:flex;justify-content:space-between;gap:12px}.linha span{color:#566070}.linha strong{text-align:right}
table{width:100%;border-collapse:collapse;margin-top:6px}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #e1e6ee;vertical-align:top}th{background:#E0F1FA;font-size:10.5px}
tr{page-break-inside:avoid}.quando{white-space:nowrap}
.condicao{border:1px solid #d5dbe4;border-radius:10px;padding:12px 14px;margin:10px 0}
.grafico{margin:8px 0;page-break-inside:avoid}.rotulo{font-weight:bold;margin-bottom:3px}.rotulo span{font-weight:normal;color:#566070;margin-left:6px}
.fotos{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}figure{margin:0;width:31%;page-break-inside:avoid}figure img{width:100%;height:120px;object-fit:cover;border-radius:6px}
figcaption{font-size:10px;color:#566070;text-align:center}.aviso{margin-top:26px;color:#566070;font-size:10px;border-top:1px solid #e1e6ee;padding-top:8px}
figure.exame{width:100%;page-break-before:always}figure.exame img{height:auto;max-height:235mm;object-fit:contain}figure.exame figcaption{font-size:12px;text-align:left;margin-bottom:6px}
@media print{body{margin:14mm}}`

/**
 * HTML do relatório. Com `condicaoId`, sai o relatório de uma condição só
 * (gráficos, registros e mais fotos); sem ele, o relatório completo. Seções
 * sem nenhum dado no período não aparecem, e as que o tutor tirou são citadas
 * no fim, para quem lê saber que o documento não traz tudo.
 */
export function htmlRelatorio(d: DadosRelatorio, condicaoId?: string | null, { ocultas = [], preConsulta = null, documentos = null }: OpcoesRelatorio = {}): string {
  const tem = (s: SecaoRelatorio) => !ocultas.includes(s)
  const desde = inicioDoPeriodo(d.hoje, d.dias)
  const { pet } = d
  const identidade = [pet.especie === 'gato' ? 'Gato' : pet.especie === 'cao' || pet.especie === 'cachorro' ? 'Cão' : null, pet.raca, pet.sexo === 'femea' ? 'Fêmea' : pet.sexo === 'macho' ? 'Macho' : null]
    .filter(Boolean)
    .join(' · ')
  const linha = (rotulo: string, valor: string | null | undefined) => (valor?.trim() ? `<div class="linha"><span>${e(rotulo)}</span><strong>${e(valor)}</strong></div>` : '')
  const dadosPet = [
    linha('Idade', idadeTexto(pet.nascimento, d.hoje)),
    linha('Peso atual', pet.peso_atual ? `${formatarNumero(Number(pet.peso_atual))} kg` : null),
    linha('Castrado', pet.castrado == null ? null : pet.castrado ? 'Sim' : 'Não'),
    linha('Alergias e condições informadas', pet.alergias),
    linha('Tutor', d.tutor),
  ].join('')

  const umaSo = condicaoId ? d.condicoes.filter((c) => c.condicao.id === condicaoId) : null
  const condicoes = umaSo ?? d.condicoes.filter((c) => c.condicao.ativa || c.registros.some((r) => diaDoInstante(r.registrado_em) >= desde))
  const secoesCondicoes = condicoes.map((c) => secaoCondicao(c, d, desde, umaSo ? 12 : tem('fotos') ? 3 : 0)).join('')
  const ligadosDaCondicao = umaSo ? { ...d, tratamentos: d.tratamentos.filter((t) => t.condicao_id === condicaoId) } : d

  const corpo = umaSo
    ? `${secoesCondicoes}${secaoTratamentos(ligadosDaCondicao, desde)}`
    : [
        tem('condicoes') && secoesCondicoes ? `<h2>Condições em acompanhamento</h2>${secoesCondicoes}` : '',
        tem('diario') ? secaoDiario(d, desde) : '',
        tem('tratamentos') ? secaoTratamentos(d, desde) : '',
        tem('peso') ? secaoPeso(d, desde) : '',
        tem('vacinas') ? secaoVacinas(d) : '',
        tem('consultas') ? secaoConsultas(d, desde) : '',
        documentos ? secaoDocumentos(documentos) : '',
      ].join('')
  const retiradas = umaSo ? [] : SECOES_RELATORIO.filter((s) => !tem(s.chave)).map((s) => s.rotulo)
  const titulo = umaSo?.[0] ? `Relatório de ${umaSo[0].definicao.nome}` : preConsulta ? 'Relatório pré-consulta' : documentos ? 'Dossiê do veterinário' : 'Relatório de saúde'

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${ESTILO}</style></head><body>
    <header><h1>${e(pet.nome)}</h1><div class="sub">${e([identidade, titulo].filter(Boolean).join(' · '))}</div>
    <div class="sub">Período: ${e(data(desde))} a ${e(data(d.hoje))} (${d.dias} dias) · Gerado em ${e(data(d.hoje))}</div></header>
    ${dadosPet ? `<div class="grid">${dadosPet}</div>` : ''}
    ${preConsulta && !umaSo ? secaoMudancas(preConsulta.consulta, preConsulta.mudancas.filter((g) => tem(g.secao)), d.dias) : ''}
    ${corpo.trim() ? corpo : '<p class="sub">Nenhum registro no período escolhido.</p>'}
    ${retiradas.length ? `<p class="sub">O tutor escolheu não incluir: ${e(retiradas.join(', '))}.</p>` : ''}
    <p class="aviso">${e(AVISO_RELATORIO)}</p>
  </body></html>`
}

/** O relatório teria algum conteúdo além do cabeçalho? */
export function relatorioTemDados(d: DadosRelatorio, condicaoId?: string | null, ocultas: SecaoRelatorio[] = []): boolean {
  const tem = (s: SecaoRelatorio) => !ocultas.includes(s)
  const desde = inicioDoPeriodo(d.hoje, d.dias)
  if (condicaoId) return d.condicoes.some((c) => c.condicao.id === condicaoId)
  return (
    (tem('condicoes') && d.condicoes.length > 0) ||
    (tem('diario') && d.diario.some((r) => r.data >= desde)) ||
    (tem('tratamentos') && d.tratamentos.length > 0) ||
    (tem('peso') && d.pesos.some((p) => p.medido_em >= desde)) ||
    (tem('vacinas') && d.vacinas.length > 0) ||
    (tem('consultas') && d.consultas.some((c) => c.realizada_em.slice(0, 10) >= desde))
  )
}
