/**
 * Perfil de alergias do pet: regras e textos. O formato de `textoAlergias` é
 * o mesmo da função `alergias_texto` do banco, que alimenta a ficha de
 * emergência, a carteirinha por link, o QR e o cuidador. Arquivo sem rede.
 */
export type TipoAlergia = 'alimento' | 'medicamento' | 'picada' | 'ambiente' | 'contato' | 'outro'
export type Gravidade = 'leve' | 'moderada' | 'grave'

/** Linha de public.alergias_pet. */
export type Alergia = {
  id: string
  pet_id: string
  tipo: TipoAlergia
  nome: string
  /** Null = a pessoa não sabe dizer. */
  gravidade: Gravidade | null
  reacao: string | null
  /** Falso = suspeita de quem cuida. */
  confirmada: boolean
}

/** Alimento marcado como alergia em Restrições alimentares. */
export type RestricaoAlergia = { alimento: string; observacao: string | null }

export type PerfilAlergias = { alergias: Alergia[]; restricoes: RestricaoAlergia[] }

export const TIPOS_ALERGIA: { valor: TipoAlergia; rotulo: string; curto: string | null }[] = [
  { valor: 'alimento', rotulo: 'Alimento', curto: 'alimento' },
  { valor: 'medicamento', rotulo: 'Remédio', curto: 'remédio' },
  { valor: 'picada', rotulo: 'Picada ou pulga', curto: 'picada ou pulga' },
  { valor: 'ambiente', rotulo: 'Ambiente', curto: 'ambiente' },
  { valor: 'contato', rotulo: 'Contato', curto: 'contato' },
  { valor: 'outro', rotulo: 'Outro', curto: null },
]

export const GRAVIDADES: { valor: Gravidade; rotulo: string }[] = [
  { valor: 'leve', rotulo: 'Leve' },
  { valor: 'moderada', rotulo: 'Moderada' },
  { valor: 'grave', rotulo: 'Grave' },
]

export const LIMITE_NOME_ALERGIA = 80
export const LIMITE_REACAO = 160

const ORDEM: Record<Gravidade, number> = { grave: 0, moderada: 1, leve: 2 }
const chave = (nome: string) => nome.trim().toLocaleLowerCase('pt-BR')

/** Graves primeiro; depois por nome. */
export function ordenarAlergias(lista: Alergia[]): Alergia[] {
  const peso = (a: Alergia) => (a.gravidade ? ORDEM[a.gravidade] : 3)
  return [...lista].sort((a, b) => peso(a) - peso(b) || a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** "remédio, grave, confirmada pelo veterinário". */
export function detalheAlergia(a: Pick<Alergia, 'tipo' | 'gravidade' | 'confirmada'>): string {
  return [TIPOS_ALERGIA.find((t) => t.valor === a.tipo)?.curto, a.gravidade, a.confirmada ? 'confirmada pelo veterinário' : 'suspeita'].filter(Boolean).join(', ')
}

/** Restrições que ainda não estão no perfil com o mesmo nome. */
export function restricoesForaDoPerfil(p: PerfilAlergias): RestricaoAlergia[] {
  const nomes = new Set(p.alergias.map((a) => chave(a.nome)))
  return p.restricoes.filter((r) => !nomes.has(chave(r.alimento)))
}

/** Cada alergia como uma linha; o texto livre do cadastro não entra aqui. */
export function linhasAlergias(p: PerfilAlergias): string[] {
  return [
    ...ordenarAlergias(p.alergias).map((a) => `${a.nome.trim()} (${detalheAlergia(a)})${a.reacao?.trim() ? `: ${a.reacao.trim()}` : ''}`),
    ...restricoesForaDoPerfil(p).map((r) => `${r.alimento.trim()} (alimento)${r.observacao?.trim() ? `: ${r.observacao.trim()}` : ''}`),
  ]
}

/** O texto único da ficha e da carteirinha, com o texto livre por último. */
export function textoAlergias(p: PerfilAlergias, livre: string | null | undefined): string | null {
  return [...linhasAlergias(p), livre?.trim()].filter(Boolean).join('; ') || null
}

export type AlergiaForm = { tipo: TipoAlergia | null; nome: string; gravidade: Gravidade | null; reacao: string; confirmada: boolean }
export const ALERGIA_FORM_VAZIO: AlergiaForm = { tipo: null, nome: '', gravidade: null, reacao: '', confirmada: false }
export type AlergiaParaSalvar = Omit<Alergia, 'id' | 'pet_id'>

/** Confere o formulário contra a lista atual. `editando` é o id que está sendo corrigido. */
export function montarAlergia(f: AlergiaForm, lista: Alergia[], editando: string | null): { erro: string } | { alergia: AlergiaParaSalvar } {
  const nome = f.nome.trim().replace(/\s+/g, ' ')
  const reacao = f.reacao.trim().replace(/\s+/g, ' ')
  if (!nome) return { erro: 'Escreva a que o pet tem alergia.' }
  if (nome.length > LIMITE_NOME_ALERGIA) return { erro: `O nome pode ter até ${LIMITE_NOME_ALERGIA} letras.` }
  if (!f.tipo) return { erro: 'Escolha o tipo.' }
  if (reacao.length > LIMITE_REACAO) return { erro: `A reação pode ter até ${LIMITE_REACAO} letras.` }
  if (lista.some((a) => a.id !== editando && chave(a.nome) === chave(nome))) return { erro: `${nome} já está na lista.` }
  return { alergia: { tipo: f.tipo, nome, gravidade: f.gravidade, reacao: reacao || null, confirmada: f.confirmada } }
}

export const AVISO_ALERGIAS =
  'A lista guarda o que você e o veterinário já sabem. O PetLive não diagnostica alergia nem avalia se algo é seguro. Em reação forte, procure atendimento na hora.'
