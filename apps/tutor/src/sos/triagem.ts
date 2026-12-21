/**
 * Triagem orientativa do SOS: o tutor marca o que está vendo e o app diz
 * com que pressa procurar atendimento. Não é diagnóstico: não diz o que o
 * pet tem nem indica remédio, só a urgência e o próximo passo.
 *
 * Vai no pacote de emergência (conteudo.ts), então funciona sem internet e
 * passa pela mesma revisão veterinária antes do lançamento. Na dúvida, o
 * nível sobe: qualquer sinal de "agora" leva direto à clínica 24 h.
 * Arquivo sem Supabase nem React Native.
 */

export type Urgencia = 'agora' | 'hoje' | 'observar'

export type SinalTriagem = {
  id: string
  texto: string
  urgencia: Urgencia
  /** Para quem vale; sem o campo, cão e gato. */
  especies?: ('cao' | 'gato')[]
  /** Situação de primeiros socorros ligada ao sinal, para o atalho. */
  situacao?: string
}

export const SINAIS_TRIAGEM: SinalTriagem[] = [
  // Agora: clínica 24 h.
  { id: 'respiracao', texto: 'Respira com dificuldade, de boca aberta ou fazendo esforço', urgencia: 'agora', situacao: 'engasgo' },
  { id: 'gengiva', texto: 'Gengiva ou língua roxa, azulada ou muito branca', urgencia: 'agora' },
  { id: 'desmaio', texto: 'Desmaiou, não responde ou não consegue ficar de pé', urgencia: 'agora' },
  { id: 'convulsao', texto: 'Convulsão (tremores fortes, se debate, baba)', urgencia: 'agora', situacao: 'convulsao' },
  { id: 'sangramento', texto: 'Sangramento que não para com pressão', urgencia: 'agora', situacao: 'sangramento' },
  { id: 'trauma', texto: 'Foi atropelado, caiu de altura ou levou uma pancada forte', urgencia: 'agora', situacao: 'atropelamento-queda' },
  { id: 'barriga', texto: 'Barriga inchada e dura, tenta vomitar e não sai nada', urgencia: 'agora' },
  { id: 'toxico', texto: 'Comeu algo tóxico (chocolate, uva, remédio, veneno)', urgencia: 'agora' },
  { id: 'calor', texto: 'Ficou no calor e está ofegante demais, fraco ou babando muito', urgencia: 'agora', situacao: 'golpe-de-calor' },
  { id: 'urina-gato', texto: 'Vai à caixa de areia várias vezes e não sai urina', urgencia: 'agora', especies: ['gato'] },
  { id: 'parto', texto: 'Está em trabalho de parto há mais de 1 hora sem nascer filhote', urgencia: 'agora' },
  { id: 'dor-forte', texto: 'Dor forte: grita ao ser tocado ou fica encolhido sem se mexer', urgencia: 'agora' },
  // Hoje: veterinário nas próximas horas.
  { id: 'vomito-repetido', texto: 'Vomitou várias vezes hoje ou tem diarreia forte', urgencia: 'hoje' },
  { id: 'sangue-fezes', texto: 'Sangue no vômito, nas fezes ou na urina', urgencia: 'hoje' },
  { id: 'sem-comer-gato', texto: 'Gato sem comer há mais de 24 horas', urgencia: 'hoje', especies: ['gato'] },
  { id: 'sem-comer-cao', texto: 'Cão sem comer há mais de 2 dias', urgencia: 'hoje', especies: ['cao'] },
  { id: 'mancando', texto: 'Não apoia uma pata no chão', urgencia: 'hoje' },
  { id: 'olho', texto: 'Olho machucado, fechado, muito vermelho ou opaco', urgencia: 'hoje' },
  { id: 'picada', texto: 'Picada ou mordida com inchaço', urgencia: 'hoje', situacao: 'picada-mordida' },
  { id: 'apatico', texto: 'Muito parado e desanimado desde ontem', urgencia: 'hoje' },
  { id: 'agua-demais', texto: 'Bebendo água ou fazendo xixi muito mais que o normal', urgencia: 'hoje' },
  // Observar: acompanhe e marque consulta se não melhorar.
  { id: 'vomito-unico', texto: 'Vomitou uma vez e continua ativo e comendo', urgencia: 'observar' },
  { id: 'coceira', texto: 'Coçando mais que o normal', urgencia: 'observar' },
  { id: 'espirro', texto: 'Espirros ou nariz escorrendo, mas come e brinca', urgencia: 'observar' },
  { id: 'fezes-moles', texto: 'Fezes moles uma vez, sem sangue', urgencia: 'observar' },
]

export const ORIENTACAO: Record<Urgencia, { titulo: string; texto: string }> = {
  agora: {
    titulo: 'Vá a uma clínica 24 h agora',
    texto: 'Esses sinais podem ser graves e piorar rápido. Saia já e, se puder, ligue avisando que está a caminho. Não dê remédio por conta própria.',
  },
  hoje: {
    titulo: 'Procure o veterinário hoje',
    texto: 'Não parece uma emergência de minutos, mas precisa ser visto nas próximas horas. Se aparecer algum sinal de emergência, vá à clínica 24 h.',
  },
  observar: {
    titulo: 'Observe e marque uma consulta se não melhorar',
    texto: 'Acompanhe nas próximas 24 horas. Se piorar, se aparecer um sinal novo ou se você estiver em dúvida, procure o veterinário.',
  },
}

export const AVISO_TRIAGEM = 'Orientação de urgência, não é diagnóstico. Na dúvida, procure o veterinário.'

const PESO: Record<Urgencia, number> = { agora: 0, hoje: 1, observar: 2 }

/** Sinais que valem para a espécie (null = os dois), na ordem de urgência. */
export function sinaisDaEspecie(sinais: SinalTriagem[], especie: 'cao' | 'gato' | null): SinalTriagem[] {
  return sinais.filter((s) => !especie || !s.especies || s.especies.includes(especie))
}

/**
 * O nível mais urgente entre os sinais marcados. Nada marcado devolve null
 * (a tela pede para marcar ou ir direto à clínica). IDs desconhecidos são
 * ignorados. Situações de primeiros socorros ligadas vêm sem repetição.
 */
export function avaliarTriagem(sinais: SinalTriagem[], marcados: string[]): { urgencia: Urgencia; situacoes: string[] } | null {
  const escolhidos = sinais.filter((s) => marcados.includes(s.id))
  if (escolhidos.length === 0) return null
  const urgencia = escolhidos.reduce<Urgencia>((pior, s) => (PESO[s.urgencia] < PESO[pior] ? s.urgencia : pior), 'observar')
  const situacoes = [...new Set(escolhidos.flatMap((s) => (s.situacao ? [s.situacao] : [])))]
  return { urgencia, situacoes }
}
