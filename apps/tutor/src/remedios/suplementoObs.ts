/**
 * Efeitos adversos e resultados percebidos de um suplemento. É a anotação
 * do tutor para mostrar ao veterinário: o app não avalia se o suplemento
 * funciona nem se o efeito veio dele.
 * Arquivo sem Supabase nem React Native.
 */
export const TIPOS_OBSERVACAO = [
  { valor: 'resultado', rotulo: 'Resultado percebido' },
  { valor: 'efeito_adverso', rotulo: 'Efeito adverso' },
] as const
export type TipoObservacao = (typeof TIPOS_OBSERVACAO)[number]['valor']
export const rotuloObservacao = (tipo: string) => TIPOS_OBSERVACAO.find((t) => t.valor === tipo)?.rotulo ?? 'Anotação'

/** Linha de public.suplemento_observacoes. */
export type ObservacaoSuplemento = {
  id: string
  medication_id: string
  pet_id: string
  tipo: string
  /** 'YYYY-MM-DD'. */
  data: string
  texto: string
  criado_por: string | null
}

/** Confere uma anotação. `data` e `hoje` em 'YYYY-MM-DD'; `data` null = data digitada inválida. */
export function montarObservacao(
  tipo: TipoObservacao | null,
  texto: string,
  data: string | null,
  hoje: string,
): { erro: string } | { observacao: { tipo: TipoObservacao; texto: string; data: string } } {
  if (!tipo) return { erro: 'Escolha se é um resultado percebido ou um efeito adverso.' }
  const limpo = texto.trim()
  if (!limpo) return { erro: 'Descreva o que você percebeu.' }
  if (limpo.length > 500) return { erro: 'A anotação pode ter até 500 caracteres.' }
  if (!data) return { erro: 'Digite a data no formato dd/mm/aaaa.' }
  if (data > hoje) return { erro: 'A data não pode ser no futuro.' }
  return { observacao: { tipo, texto: limpo, data } }
}

/** "2 resultados · 1 efeito adverso"; vazio sem anotações. */
export function resumoObservacoes(lista: Pick<ObservacaoSuplemento, 'tipo'>[]): string {
  const resultados = lista.filter((o) => o.tipo === 'resultado').length
  const adversos = lista.filter((o) => o.tipo === 'efeito_adverso').length
  return [
    resultados ? `${resultados} ${resultados === 1 ? 'resultado' : 'resultados'}` : null,
    adversos ? `${adversos} ${adversos === 1 ? 'efeito adverso' : 'efeitos adversos'}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

export const AVISO_OBSERVACAO =
  'Estas anotações são para você mostrar ao veterinário. Um efeito adverso pede contato com ele antes da próxima dose; em caso de reação forte, use o SOS.'
