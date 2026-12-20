/**
 * PetLive Academy: biblioteca de artigos curtos para o tutor, com busca,
 * categorias e leitura sem internet. Os artigos vêm no app (artigos.ts) e
 * os publicados no servidor (tabela academy_artigos) somam ou substituem
 * pelo mesmo id. Conteúdo geral: não substitui o veterinário.
 * Arquivo sem Supabase nem React Native.
 */
import { normalizar } from '../sos/conteudo'

export const CATEGORIAS = [
  { valor: 'saude', rotulo: 'Saúde' },
  { valor: 'alimentacao', rotulo: 'Alimentação' },
  { valor: 'comportamento', rotulo: 'Comportamento' },
  { valor: 'cuidados', rotulo: 'Cuidados' },
  { valor: 'fases', rotulo: 'Fases da vida' },
  { valor: 'condicoes', rotulo: 'Condições' },
] as const
export type Categoria = (typeof CATEGORIAS)[number]['valor']
export const rotuloCategoria = (c: string) => CATEGORIAS.find((x) => x.valor === c)?.rotulo ?? 'Artigos'

/** Bloco do texto do artigo: parágrafo, intertítulo ou lista. */
export type Bloco = { tipo: 'p'; texto: string } | { tipo: 'titulo'; texto: string } | { tipo: 'lista'; itens: string[] }

export type Artigo = {
  id: string
  categoria: Categoria
  titulo: string
  resumo: string
  corpo: Bloco[]
  /** Para quem vale; vazio = cão e gato. */
  especies: ('cao' | 'gato')[]
  /** Faixa de idade em meses (null = qualquer). */
  idade_min_meses: number | null
  idade_max_meses: number | null
  /** Chaves de catalogo_condicoes (doenca_renal, obesidade...). */
  condicoes: string[]
  /** Raças (minúsculas, sem acento) para quem o artigo é mais útil. */
  racas: string[]
  minutos: number
  revisado_por: string | null
  crmv: string | null
  /** 'AAAA-MM-DD' da última atualização. */
  atualizado_em: string
}

/** Junta os artigos do app com os do servidor: o do servidor vale quando o id é o mesmo. */
export function juntarArtigos(embutidos: Artigo[], doServidor: Artigo[]): Artigo[] {
  const porId = new Map(embutidos.map((a) => [a.id, a]))
  for (const a of doServidor) porId.set(a.id, a)
  return [...porId.values()].sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'))
}

/** Confere o artigo que veio do servidor (ou do cache) antes de mostrar. */
export function artigoValido(a: unknown): a is Artigo {
  const x = a as Artigo | null
  return (
    typeof x?.id === 'string' &&
    typeof x.titulo === 'string' &&
    typeof x.resumo === 'string' &&
    CATEGORIAS.some((c) => c.valor === x.categoria) &&
    Array.isArray(x.corpo) &&
    x.corpo.every((b) => (b?.tipo === 'lista' ? Array.isArray(b.itens) : (b?.tipo === 'p' || b?.tipo === 'titulo') && typeof b.texto === 'string')) &&
    Array.isArray(x.especies) &&
    Array.isArray(x.condicoes) &&
    Array.isArray(x.racas)
  )
}

/** Busca por título, resumo e texto; categoria opcional. */
export function buscarArtigos(artigos: Artigo[], busca: string, categoria: Categoria | null): Artigo[] {
  const termo = normalizar(busca)
  return artigos.filter((a) => {
    if (categoria && a.categoria !== categoria) return false
    if (!termo) return true
    const texto = [a.titulo, a.resumo, ...a.corpo.flatMap((b) => (b.tipo === 'lista' ? b.itens : [b.texto]))].map(normalizar).join(' ')
    return texto.includes(termo)
  })
}

/** Idade em meses completos a partir de 'AAAA-MM-DD'. Null sem data. */
export function idadeEmMeses(nascimento: string | null, hoje: Date): number | null {
  if (!nascimento) return null
  const [a, m, d] = nascimento.split('-').map(Number)
  if (!a || !m || !d) return null
  let meses = (hoje.getFullYear() - a) * 12 + (hoje.getMonth() + 1 - m)
  if (hoje.getDate() < d) meses -= 1
  return Math.max(0, meses)
}

export type PerfilPet = { especie: 'cao' | 'gato'; idadeMeses: number | null; raca: string | null; condicoes: string[] }

/**
 * Artigos para o pet, do mais ao menos ligado a ele: condição em
 * acompanhamento pesa mais, depois raça e fase da vida. Só entram os que
 * valem para a espécie e a idade e têm ao menos uma ligação específica
 * (artigo geral não aparece aqui, só na biblioteca).
 */
export function artigosParaOPet(artigos: Artigo[], pet: PerfilPet, limite = 6): Artigo[] {
  const raca = pet.raca ? normalizar(pet.raca) : null
  const pontuados = artigos.flatMap((a) => {
    if (a.especies.length > 0 && !a.especies.includes(pet.especie)) return []
    const temFaixa = a.idade_min_meses != null || a.idade_max_meses != null
    if (temFaixa) {
      if (pet.idadeMeses == null) return []
      if (a.idade_min_meses != null && pet.idadeMeses < a.idade_min_meses) return []
      if (a.idade_max_meses != null && pet.idadeMeses > a.idade_max_meses) return []
    }
    let pontos = 0
    if (a.condicoes.some((c) => pet.condicoes.includes(c))) pontos += 4
    else if (a.condicoes.length > 0) return []
    if (raca && a.racas.some((r) => raca.includes(normalizar(r)))) pontos += 3
    if (temFaixa) pontos += 2
    if (a.especies.length === 1) pontos += 1
    return pontos > 0 ? [{ a, pontos }] : []
  })
  return pontuados.sort((x, y) => y.pontos - x.pontos || x.a.titulo.localeCompare(y.a.titulo, 'pt-BR')).slice(0, limite).map((x) => x.a)
}

export const AVISO_ACADEMY = 'Conteúdo educativo, não substitui a consulta. Cada pet é diferente: siga a orientação do seu veterinário.'

/** Rodapé do artigo: quem revisou ou o aviso de pendência. */
export function textoRevisaoArtigo(a: Pick<Artigo, 'revisado_por' | 'crmv' | 'atualizado_em'>): string {
  const data = a.atualizado_em.split('-').reverse().join('/')
  if (!a.revisado_por) return `Atualizado em ${data}. Revisão veterinária pendente.`
  return `Revisado por ${a.revisado_por}${a.crmv ? ` (CRMV ${a.crmv})` : ''}. Atualizado em ${data}.`
}
