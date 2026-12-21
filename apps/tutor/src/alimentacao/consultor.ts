/**
 * Consultor de alimentos: o tutor busca um alimento e vê se ele é seguro,
 * pede moderação ou é tóxico para cão ou gato. Os tóxicos vêm do pacote de
 * emergência (src/sos/conteudo.ts), que já leva ao passo a passo de
 * intoxicação; aqui ficam os alimentos seguros e os que pedem cuidado.
 *
 * IMPORTANTE: como o conteúdo de emergência, precisa de revisão
 * veterinária antes do lançamento ([BACKEND] Alimentação: base de alimentos
 * seguros e proibidos, revisada por veterinário). Nada de quantidades:
 * a porção é sempre com o veterinário.
 * Arquivo sem Supabase nem React Native.
 */
import { normalizar, type ItemToxico } from '../sos/conteudo'

export type Especie = 'cao' | 'gato'
export type NivelAlimento = 'seguro' | 'moderacao' | 'toxico'

export type AlimentoConsulta = {
  id: string
  nome: string
  sinonimos: string[]
  nivel: NivelAlimento
  especies: Especie[]
  /** Uma linha: por que é seguro ou o cuidado que pede. */
  nota: string
  /** Só nos tóxicos: liga ao item do pacote de emergência. */
  toxicoId?: string
}

const SEM_TEMPERO = 'Sempre cozido ou in natura, sem sal, óleo, alho, cebola ou tempero.'

/** Alimentos do dia a dia que costumam ser seguros ou pedem moderação (sem tóxicos: esses vêm do pacote de emergência). */
export const BASE_ALIMENTOS: AlimentoConsulta[] = [
  { id: 'cenoura', nome: 'Cenoura', sinonimos: ['cenoura crua', 'cenoura cozida'], nivel: 'seguro', especies: ['cao', 'gato'], nota: `Pode crua ou cozida, em pedaços pequenos. ${SEM_TEMPERO}` },
  { id: 'abobora', nome: 'Abóbora', sinonimos: ['jerimum', 'moranga', 'cabotia'], nivel: 'seguro', especies: ['cao', 'gato'], nota: `Cozida e sem casca e sementes. ${SEM_TEMPERO}` },
  { id: 'chuchu', nome: 'Chuchu', sinonimos: [], nivel: 'seguro', especies: ['cao', 'gato'], nota: `Cozido. ${SEM_TEMPERO}` },
  { id: 'abobrinha', nome: 'Abobrinha', sinonimos: [], nivel: 'seguro', especies: ['cao', 'gato'], nota: `Cozida ou crua em pedaços. ${SEM_TEMPERO}` },
  { id: 'vagem', nome: 'Vagem', sinonimos: [], nivel: 'seguro', especies: ['cao'], nota: `Cozida, sem tempero. ${SEM_TEMPERO}` },
  { id: 'brocolis', nome: 'Brócolis', sinonimos: ['brocolis'], nivel: 'moderacao', especies: ['cao'], nota: 'Cozido e em pouca quantidade: em excesso dá gases e incomoda o estômago.' },
  { id: 'batata-doce', nome: 'Batata-doce', sinonimos: ['batata doce'], nivel: 'seguro', especies: ['cao'], nota: `Sempre cozida, nunca crua. ${SEM_TEMPERO}` },
  { id: 'batata', nome: 'Batata inglesa', sinonimos: ['batata'], nivel: 'moderacao', especies: ['cao'], nota: 'Só cozida e sem casca. Crua ou com partes verdes faz mal.' },
  { id: 'arroz', nome: 'Arroz', sinonimos: ['arroz branco', 'arroz cozido'], nivel: 'seguro', especies: ['cao', 'gato'], nota: `Cozido e puro. ${SEM_TEMPERO}` },
  { id: 'frango', nome: 'Frango cozido', sinonimos: ['frango', 'peito de frango', 'galinha'], nivel: 'seguro', especies: ['cao', 'gato'], nota: 'Cozido, sem pele, sem osso e sem tempero. Osso cozido é perigoso.' },
  { id: 'carne', nome: 'Carne bovina cozida', sinonimos: ['carne', 'carne moida', 'patinho'], nivel: 'seguro', especies: ['cao', 'gato'], nota: 'Cozida, magra, sem osso e sem tempero.' },
  { id: 'peixe', nome: 'Peixe cozido', sinonimos: ['peixe', 'tilapia', 'salmao', 'sardinha'], nivel: 'moderacao', especies: ['cao', 'gato'], nota: 'Cozido, sem espinhas e sem tempero. Cru ou em conserva com sal, não.' },
  { id: 'ovo', nome: 'Ovo cozido', sinonimos: ['ovo'], nivel: 'moderacao', especies: ['cao', 'gato'], nota: 'Bem cozido e de vez em quando. Ovo cru, não.' },
  { id: 'maca', nome: 'Maçã', sinonimos: ['maca'], nivel: 'seguro', especies: ['cao'], nota: 'Sem sementes e sem o miolo, em pedaços.' },
  { id: 'banana', nome: 'Banana', sinonimos: [], nivel: 'moderacao', especies: ['cao'], nota: 'Pouca quantidade: tem bastante açúcar.' },
  { id: 'melancia', nome: 'Melancia', sinonimos: [], nivel: 'seguro', especies: ['cao'], nota: 'Sem sementes e sem a casca.' },
  { id: 'melao', nome: 'Melão', sinonimos: ['melao'], nivel: 'seguro', especies: ['cao'], nota: 'Sem sementes e sem a casca, em pouca quantidade.' },
  { id: 'pera', nome: 'Pera', sinonimos: [], nivel: 'seguro', especies: ['cao'], nota: 'Sem sementes e sem o miolo.' },
  { id: 'mamao', nome: 'Mamão', sinonimos: ['papaia'], nivel: 'seguro', especies: ['cao'], nota: 'Sem sementes e sem a casca.' },
  { id: 'morango', nome: 'Morango', sinonimos: [], nivel: 'moderacao', especies: ['cao'], nota: 'Lavado e em pouca quantidade.' },
  { id: 'manga', nome: 'Manga', sinonimos: [], nivel: 'moderacao', especies: ['cao'], nota: 'Sem caroço e sem casca, pouca quantidade.' },
  { id: 'pepino', nome: 'Pepino', sinonimos: [], nivel: 'seguro', especies: ['cao'], nota: 'Cru, em rodelas, sem tempero.' },
  { id: 'aveia', nome: 'Aveia', sinonimos: [], nivel: 'moderacao', especies: ['cao'], nota: 'Cozida em água, sem açúcar e sem leite.' },
  { id: 'iogurte', nome: 'Iogurte natural', sinonimos: ['iogurte'], nivel: 'moderacao', especies: ['cao'], nota: 'Só o natural, sem açúcar e sem adoçante (xilitol é tóxico). Muitos pets não toleram lactose.' },
  { id: 'leite', nome: 'Leite', sinonimos: ['leite de vaca'], nivel: 'moderacao', especies: ['cao', 'gato'], nota: 'Muitos cães e gatos adultos não digerem lactose: pode dar diarreia.' },
  { id: 'queijo', nome: 'Queijo', sinonimos: [], nivel: 'moderacao', especies: ['cao'], nota: 'Pouco e só os magros: tem gordura e sal.' },
  { id: 'pao', nome: 'Pão', sinonimos: ['pao frances'], nivel: 'moderacao', especies: ['cao'], nota: 'Não alimenta e engorda. Massa crua de pão é perigosa.' },
  { id: 'pipoca', nome: 'Pipoca', sinonimos: [], nivel: 'moderacao', especies: ['cao'], nota: 'Só estourada sem sal, óleo ou manteiga, e sem os grãos duros.' },
  { id: 'amendoim', nome: 'Amendoim', sinonimos: ['pasta de amendoim'], nivel: 'moderacao', especies: ['cao'], nota: 'Sem sal. Confira se a pasta não tem xilitol, que é tóxico.' },
  { id: 'atum', nome: 'Atum', sinonimos: ['atum em lata'], nivel: 'moderacao', especies: ['gato', 'cao'], nota: 'De vez em quando, em água e sem sal. Não é alimento completo para gato.' },
  { id: 'figado', nome: 'Fígado cozido', sinonimos: ['figado'], nivel: 'moderacao', especies: ['cao', 'gato'], nota: 'Cozido e pouco: em excesso dá vitamina A demais.' },
  { id: 'capim', nome: 'Capim para gato', sinonimos: ['grama de gato', 'capim de gato', 'trigo para gato'], nivel: 'seguro', especies: ['gato'], nota: 'O capim próprio para gatos ajuda na digestão. Plantas de jardim podem ser tóxicas.' },
]

export const ROTULO_NIVEL: Record<NivelAlimento, string> = { seguro: 'Pode dar', moderacao: 'Com moderação', toxico: 'Tóxico: não dê' }

/** Tóxicos do pacote de emergência, no formato do consultor. */
export function toxicosParaConsulta(toxicos: ItemToxico[]): AlimentoConsulta[] {
  return toxicos.map((t) => ({
    id: `toxico:${t.id}`,
    nome: t.nome,
    sinonimos: t.sinonimos,
    nivel: 'toxico' as const,
    especies: t.especies,
    nota: t.resumo,
    toxicoId: t.id,
  }))
}

const ORDEM: Record<NivelAlimento, number> = { toxico: 0, moderacao: 1, seguro: 2 }

/**
 * Busca por nome ou sinônimo, só os que valem para a espécie (null = as
 * duas). Tóxicos primeiro, depois moderação e seguros. Um alimento que é
 * tóxico para a espécie nunca aparece também como seguro.
 */
export function consultarAlimentos(base: AlimentoConsulta[], toxicos: ItemToxico[], busca: string, especie: Especie | null): AlimentoConsulta[] {
  const termo = normalizar(busca)
  const todos = [...toxicosParaConsulta(toxicos), ...base]
  const daEspecie = todos.filter((a) => !especie || a.especies.includes(especie))
  const achados = termo ? daEspecie.filter((a) => normalizar(a.nome).includes(termo) || a.sinonimos.some((s) => normalizar(s).includes(termo))) : daEspecie
  const nomesToxicos = new Set(achados.filter((a) => a.nivel === 'toxico').flatMap((a) => [normalizar(a.nome), ...a.sinonimos.map(normalizar)]))
  return achados
    .filter((a) => a.nivel === 'toxico' || !nomesToxicos.has(normalizar(a.nome)))
    .sort((a, b) => ORDEM[a.nivel] - ORDEM[b.nivel] || a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** Mensagem quando a busca não acha nada: na dúvida, não dê. */
export const SEM_RESULTADO = 'Não achamos esse alimento. Na dúvida, não dê e pergunte ao veterinário. Se ele já comeu e passou mal, use o SOS.'

export const AVISO_CONSULTOR = 'Orientação geral, não substitui o veterinário. Pets com doença, alergia ou dieta terapêutica podem ter outras restrições. Quantidades, sempre com o veterinário.'
