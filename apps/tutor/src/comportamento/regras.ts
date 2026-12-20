/**
 * Comportamento do pet: diário comportamental, adestramento (progresso por
 * comando), socialização e enriquecimento, e o que é próprio dos gatos.
 * Organiza o que o tutor observa; casos de agressividade, medo intenso ou
 * sofrimento pedem veterinário ou profissional de comportamento.
 * Arquivo sem Supabase nem React Native.
 */

export type Especie = 'cao' | 'gato'
export type TipoRegistro = 'comportamento' | 'treino' | 'socializacao' | 'enriquecimento'
export type Resultado = 'bom' | 'parcial' | 'dificil'

export const RESULTADOS: { valor: Resultado; rotulo: string }[] = [
  { valor: 'bom', rotulo: 'Foi bem' },
  { valor: 'parcial', rotulo: 'Mais ou menos' },
  { valor: 'dificil', rotulo: 'Foi difícil' },
]

/** Comportamentos para o diário (o tutor pode escrever outro). */
export const COMPORTAMENTOS: { valor: string; rotulo: string; especies?: Especie[] }[] = [
  { valor: 'latidos', rotulo: 'Latidos ou choro', especies: ['cao'] },
  { valor: 'miados', rotulo: 'Miados excessivos', especies: ['gato'] },
  { valor: 'destruicao', rotulo: 'Destruiu objetos' },
  { valor: 'xixi_fora', rotulo: 'Xixi ou cocô fora do lugar' },
  { valor: 'medo', rotulo: 'Medo ou se escondeu' },
  { valor: 'agressividade', rotulo: 'Rosnou, mordeu ou atacou' },
  { valor: 'puxar_guia', rotulo: 'Puxou a guia', especies: ['cao'] },
  { valor: 'pular', rotulo: 'Pulou nas pessoas', especies: ['cao'] },
  { valor: 'arranhar_moveis', rotulo: 'Arranhou móveis', especies: ['gato'] },
  { valor: 'lambedura', rotulo: 'Lambeu ou mordeu o corpo sem parar' },
  { valor: 'agitacao', rotulo: 'Agitação ou não sossegou' },
  { valor: 'ansiedade_sozinho', rotulo: 'Sofreu quando ficou sozinho' },
]

/** Comandos do adestramento, com a dica de como ensinar. */
export const COMANDOS: { valor: string; rotulo: string; dica: string; especies: Especie[] }[] = [
  { valor: 'nome', rotulo: 'Atender pelo nome', dica: 'Diga o nome e recompense quando ele olhar para você.', especies: ['cao', 'gato'] },
  { valor: 'senta', rotulo: 'Senta', dica: 'Leve o petisco acima do focinho, para trás; quando sentar, recompense.', especies: ['cao', 'gato'] },
  { valor: 'deita', rotulo: 'Deita', dica: 'Do senta, leve o petisco ao chão, entre as patas.', especies: ['cao'] },
  { valor: 'fica', rotulo: 'Fica', dica: 'Peça senta, dê um passo para trás e volte para recompensar. Aumente aos poucos.', especies: ['cao'] },
  { valor: 'vem', rotulo: 'Vem', dica: 'Chame animado, de perto, e faça festa quando chegar. Nunca chame para dar bronca.', especies: ['cao', 'gato'] },
  { valor: 'junto', rotulo: 'Andar junto sem puxar', dica: 'Pare quando ele puxar; ande quando a guia afrouxar.', especies: ['cao'] },
  { valor: 'solta', rotulo: 'Solta', dica: 'Troque o brinquedo por um petisco e diga a palavra na hora em que ele soltar.', especies: ['cao'] },
  { valor: 'lugar', rotulo: 'Ir para a caminha', dica: 'Recompense sempre que ele for para a cama, até associar à palavra.', especies: ['cao'] },
  { valor: 'caixa_transporte', rotulo: 'Entrar na caixa de transporte', dica: 'Deixe a caixa aberta em casa, com petiscos e manta. Feche por segundos e aumente.', especies: ['gato', 'cao'] },
  { valor: 'manipulacao', rotulo: 'Aceitar toque nas patas e boca', dica: 'Toques curtos, seguidos de petisco. Ajuda no veterinário e no corte de unhas.', especies: ['cao', 'gato'] },
]

/** Socialização: experiências boas, aos poucos (principalmente filhotes). */
export const SOCIALIZACAO: { valor: string; rotulo: string; especies: Especie[] }[] = [
  { valor: 'pessoas', rotulo: 'Pessoas novas (crianças, idosos, chapéu)', especies: ['cao', 'gato'] },
  { valor: 'caes', rotulo: 'Cães calmos e vacinados', especies: ['cao'] },
  { valor: 'gatos', rotulo: 'Outros gatos, com apresentação gradual', especies: ['gato'] },
  { valor: 'sons', rotulo: 'Sons da casa (aspirador, secador, campainha)', especies: ['cao', 'gato'] },
  { valor: 'rua', rotulo: 'Rua, carros e bicicletas', especies: ['cao'] },
  { valor: 'carro', rotulo: 'Passeio de carro', especies: ['cao', 'gato'] },
  { valor: 'veterinario', rotulo: 'Visita só para conhecer a clínica', especies: ['cao', 'gato'] },
  { valor: 'superficies', rotulo: 'Pisos e superfícies diferentes', especies: ['cao', 'gato'] },
]

/** Enriquecimento ambiental: ideias para a mente e o corpo. */
export const ENRIQUECIMENTO: { valor: string; rotulo: string; especies: Especie[] }[] = [
  { valor: 'brinquedo_recheado', rotulo: 'Brinquedo recheado com petisco ou ração', especies: ['cao', 'gato'] },
  { valor: 'faro', rotulo: 'Esconder petiscos para farejar', especies: ['cao', 'gato'] },
  { valor: 'tapete_lamber', rotulo: 'Tapete de lamber', especies: ['cao'] },
  { valor: 'passeio_novo', rotulo: 'Passeio por um caminho novo', especies: ['cao'] },
  { valor: 'caixa_papelao', rotulo: 'Caixa de papelão para explorar', especies: ['gato', 'cao'] },
  { valor: 'varinha', rotulo: 'Caça com varinha', especies: ['gato'] },
  { valor: 'lugares_altos', rotulo: 'Prateleira ou nicho no alto', especies: ['gato'] },
  { valor: 'janela', rotulo: 'Janela protegida com tela para observar', especies: ['gato'] },
  { valor: 'arranhador', rotulo: 'Arranhador novo ou em outro lugar', especies: ['gato'] },
  { valor: 'capim', rotulo: 'Capim próprio para gatos', especies: ['gato'] },
  { valor: 'jogo_desafio', rotulo: 'Jogo de desafio (comedouro lento, quebra-cabeça)', especies: ['cao', 'gato'] },
]

/** Comportamento felino: o que costuma ser normal e o que merece atenção. */
export const FELINO: { titulo: string; texto: string; atencao?: boolean }[] = [
  { titulo: 'Arranhar é necessidade', texto: 'Gatos arranham para marcar território e cuidar das unhas. Ofereça arranhadores perto de onde ele dorme e dos móveis preferidos.' },
  { titulo: 'Esconder-se é normal', texto: 'Ter um esconderijo dá segurança. Deixe caixas e nichos e não puxe o gato de lá.' },
  { titulo: 'Rotina importa', texto: 'Mudanças (móveis, visitas, outro pet) estressam. Faça mudanças aos poucos e mantenha horários.' },
  { titulo: 'Recursos separados', texto: 'Comida, água e caixa de areia em lugares diferentes. Com mais de um gato, um conjunto para cada.' },
  { titulo: 'Brincar como caça', texto: 'Sessões curtas de "caça" com varinha, terminando com um petisco, imitam o ciclo natural e acalmam.' },
  { titulo: 'Xixi fora da caixa', texto: 'Pode ser a caixa (suja, lugar, areia) ou doença urinária. Esforço para urinar é urgência.', atencao: true },
  { titulo: 'Lambedura excessiva ou falhas no pelo', texto: 'Pode ser estresse, alergia ou dor. Vale consulta.', atencao: true },
  { titulo: 'Mudança brusca de humor', texto: 'Gato que fica agressivo ou some de repente pode estar com dor. Procure o veterinário.', atencao: true },
]

export const daEspecie = <T extends { especies?: Especie[] }>(lista: T[], especie: Especie) => lista.filter((x) => !x.especies || x.especies.includes(especie))

export const rotuloDe = (lista: { valor: string; rotulo: string }[], valor: string) => lista.find((x) => x.valor === valor)?.rotulo ?? valor

type Registro = { tipo: TipoRegistro; assunto: string; resultado: Resultado | null; dia: string }

export type EstadoComando = 'nao_comecou' | 'aprendendo' | 'aprendido'

/**
 * Progresso de um comando: aprendido com 3 treinos bons seguidos (os mais
 * recentes); aprendendo se já treinou; não começou se não há treino.
 */
export function estadoDoComando(registros: Registro[], comando: string): { estado: EstadoComando; treinos: number } {
  const treinos = registros.filter((r) => r.tipo === 'treino' && r.assunto === comando).sort((a, b) => b.dia.localeCompare(a.dia))
  if (treinos.length === 0) return { estado: 'nao_comecou', treinos: 0 }
  const ultimos = treinos.slice(0, 3)
  const aprendido = ultimos.length === 3 && ultimos.every((t) => t.resultado === 'bom')
  return { estado: aprendido ? 'aprendido' : 'aprendendo', treinos: treinos.length }
}

/** Comportamentos que mais se repetiram no período (para levar à consulta). */
export function maisFrequentes(registros: (Registro & { intensidade: number | null })[], limite = 3): { assunto: string; vezes: number; intensidadeMedia: number | null }[] {
  const grupos = new Map<string, { vezes: number; soma: number; comNota: number }>()
  for (const r of registros) {
    if (r.tipo !== 'comportamento') continue
    const g = grupos.get(r.assunto) ?? { vezes: 0, soma: 0, comNota: 0 }
    g.vezes += 1
    if (r.intensidade != null) {
      g.soma += r.intensidade
      g.comNota += 1
    }
    grupos.set(r.assunto, g)
  }
  return [...grupos.entries()]
    .map(([assunto, g]) => ({ assunto, vezes: g.vezes, intensidadeMedia: g.comNota ? Math.round((g.soma / g.comNota) * 10) / 10 : null }))
    .sort((a, b) => b.vezes - a.vezes || a.assunto.localeCompare(b.assunto))
    .slice(0, limite)
}

/** Sinais que pedem ajuda profissional logo. */
export function precisaDeAjuda(registros: (Registro & { intensidade: number | null })[]): boolean {
  return registros.some((r) => r.tipo === 'comportamento' && (r.assunto === 'agressividade' || (r.intensidade ?? 0) >= 8))
}
