/**
 * Jornadas do pet: roteiros por fase (filhote, recém-adotado, adulto,
 * gestante, pós-operatório). Cada jornada é uma lista de etapas com o dia
 * sugerido a partir do início; o tutor marca o que fez e o progresso fica
 * salvo no pet (tabela jornadas_pet), visível para quem divide a guarda.
 *
 * As etapas organizam e lembram: datas de vacina, consulta e retorno são
 * as que o veterinário passar. Arquivo sem Supabase nem React Native.
 */
import type { Href } from 'expo-router'

export const TIPOS_JORNADA = ['filhote', 'adotado', 'adulto', 'gestante', 'pos_operatorio'] as const
export type TipoJornada = (typeof TIPOS_JORNADA)[number]

/** Para onde a etapa leva no app (o id do pet entra na hora). */
export type Destino = 'vacina' | 'consultas' | 'peso' | 'alimentacao' | 'medicamentos' | 'diario' | 'qr' | 'lembretes' | 'academy' | 'comportamento' | 'atividades' | 'corpo' | 'escore' | 'sos'

export type Etapa = {
  id: string
  /** Dia sugerido, contado do início (0 = no dia). */
  dia: number
  titulo: string
  texto: string
  destino?: Destino
  /** Artigo da Academy ligado à etapa. */
  artigo?: string
}

export type Jornada = {
  tipo: TipoJornada
  nome: string
  resumo: string
  /** Pergunta da data de início na tela. */
  rotuloInicio: string
  especies?: ('cao' | 'gato')[]
  /** Só para fêmeas. */
  femea?: boolean
  etapas: Etapa[]
}

export const JORNADAS: Jornada[] = [
  {
    tipo: 'filhote',
    nome: 'Filhote',
    resumo: 'Do primeiro dia aos 6 meses: vacinas, socialização, alimentação e rotina.',
    rotuloInicio: 'Quando o filhote chegou?',
    etapas: [
      { id: 'consulta-inicial', dia: 0, titulo: 'Primeira consulta', texto: 'Leve ao veterinário nos primeiros dias para o check-up e o calendário de vacinas e vermífugo.', destino: 'consultas' },
      { id: 'cadastro-vacinas', dia: 1, titulo: 'Registrar as vacinas que já tomou', texto: 'Copie a carteirinha do criador ou abrigo para o PetLive e crie os lembretes dos reforços.', destino: 'vacina' },
      { id: 'cantinho', dia: 1, titulo: 'Cantinho e rotina', texto: 'Cama em lugar calmo, horários fixos de comida e de dormir.', artigo: 'filhote-primeiros-dias' },
      { id: 'alimentacao', dia: 2, titulo: 'Plano de alimentação', texto: 'Cadastre a ração de filhote e as refeições do dia indicadas pelo veterinário.', destino: 'alimentacao' },
      { id: 'peso-1', dia: 7, titulo: 'Primeira pesagem', texto: 'Registre o peso para acompanhar o crescimento.', destino: 'peso' },
      { id: 'socializacao', dia: 14, titulo: 'Socialização com cuidado', texto: 'Apresente sons, pessoas e objetos em casa, sempre com petisco e calma. Rua e outros animais só quando o veterinário liberar.', destino: 'comportamento' },
      { id: 'dentes', dia: 30, titulo: 'Acostumar com a escova', texto: 'Comece a tocar na boca e na gengiva para facilitar a escovação no futuro.', artigo: 'escovacao-dentes' },
      { id: 'qr', dia: 45, titulo: 'Identificação na coleira', texto: 'Ative o QR da coleira: se ele fugir, quem achar consegue avisar você.', destino: 'qr' },
      { id: 'peso-2', dia: 60, titulo: 'Acompanhar o crescimento', texto: 'Pese de novo e leve a evolução à consulta de reforço.', destino: 'peso' },
      { id: 'comandos', dia: 90, titulo: 'Primeiros comandos', texto: 'Senta, fica e vem: sessões curtas, de poucos minutos, com recompensa.', destino: 'comportamento' },
      { id: 'castracao', dia: 120, titulo: 'Conversar sobre castração', texto: 'Pergunte ao veterinário a melhor idade para o seu pet.', destino: 'consultas' },
      { id: 'transicao-racao', dia: 170, titulo: 'Planejar a ração de adulto', texto: 'Na hora indicada pelo veterinário, faça a troca aos poucos com o cronograma da Alimentação.', destino: 'alimentacao' },
    ],
  },
  {
    tipo: 'adotado',
    nome: 'Recém-adotado',
    resumo: 'Os primeiros 30 dias em casa: adaptação, saúde e confiança.',
    rotuloInicio: 'Quando ele chegou em casa?',
    etapas: [
      { id: 'espaco', dia: 0, titulo: 'Um espaço só dele', texto: 'Deixe um cantinho calmo, com água, cama e (para gatos) caixa de areia. Deixe que ele explore no tempo dele.' },
      { id: 'documentos', dia: 1, titulo: 'Registrar o histórico', texto: 'Cadastre vacinas, vermífugos e castração informados pela ONG ou abrigo.', destino: 'vacina' },
      { id: 'consulta', dia: 3, titulo: 'Consulta de chegada', texto: 'Um check-up ajuda a conhecer a saúde dele e a planejar o que falta.', destino: 'consultas' },
      { id: 'alimentacao', dia: 3, titulo: 'Manter a ração no começo', texto: 'Use a mesma ração que ele comia. Se for trocar, faça aos poucos.', destino: 'alimentacao' },
      { id: 'diario', dia: 5, titulo: 'Observar apetite e humor', texto: 'Anote no diário como ele está comendo, dormindo e se comportando. Ajuda a ver a adaptação.', destino: 'diario' },
      { id: 'qr', dia: 7, titulo: 'Identificação', texto: 'Ative o QR da coleira: nas primeiras semanas o risco de fuga é maior.', destino: 'qr' },
      { id: 'confianca', dia: 10, titulo: 'Construir confiança', texto: 'Brincadeiras curtas e petiscos. Sem forçar colo ou contato se ele ainda estiver com medo.', destino: 'comportamento' },
      { id: 'rotina', dia: 14, titulo: 'Rotina de cuidados', texto: 'Crie os lembretes de vermífugo, antipulgas e banho.', destino: 'lembretes' },
      { id: 'balanco', dia: 30, titulo: 'Balanço do primeiro mês', texto: 'Veja o diário e o peso. Se algo preocupar, como medo intenso ou falta de apetite, fale com o veterinário.', destino: 'peso' },
    ],
  },
  {
    tipo: 'adulto',
    nome: 'Adulto saudável',
    resumo: 'Um ano de prevenção: check-up, vacinas, dentes, peso e exercícios.',
    rotuloInicio: 'Quando quer começar?',
    etapas: [
      { id: 'checkup', dia: 0, titulo: 'Check-up anual', texto: 'Agende a consulta de rotina e pergunte sobre exames de acordo com a idade.', destino: 'consultas' },
      { id: 'vacinas', dia: 7, titulo: 'Conferir as vacinas', texto: 'Veja se os reforços estão em dia e com lembrete.', destino: 'vacina' },
      { id: 'peso', dia: 14, titulo: 'Peso e condição corporal', texto: 'Registre o peso e avalie o escore corporal com o guia visual.', destino: 'escore' },
      { id: 'atividade', dia: 21, titulo: 'Meta de atividade', texto: 'Defina quanto tempo de passeio e brincadeira por dia combina com ele.', destino: 'atividades' },
      { id: 'dentes', dia: 30, titulo: 'Saúde da boca', texto: 'Escovação regular e avaliação do tártaro na consulta.', artigo: 'escovacao-dentes' },
      { id: 'parasitas', dia: 60, titulo: 'Prevenção de parasitas', texto: 'Mantenha vermífugo e antipulgas em dia com lembretes.', destino: 'lembretes', artigo: 'vermifugo-antipulgas' },
      { id: 'enriquecimento', dia: 90, titulo: 'Enriquecimento', texto: 'Brinquedos de farejar, novos passeios e desafios para a mente.', destino: 'comportamento' },
      { id: 'peso-6m', dia: 180, titulo: 'Revisar peso e alimentação', texto: 'Compare o peso com o de 6 meses atrás e ajuste com o veterinário, se precisar.', destino: 'peso' },
      { id: 'proximo-checkup', dia: 330, titulo: 'Marcar o próximo check-up', texto: 'Já deixe a próxima consulta anual agendada.', destino: 'consultas' },
    ],
  },
  {
    tipo: 'gestante',
    nome: 'Gestação',
    resumo: 'Acompanhamento da gestação ao pós-parto, com o veterinário.',
    rotuloInicio: 'Quando foi o cruzamento ou a confirmação?',
    femea: true,
    etapas: [
      { id: 'confirmar', dia: 0, titulo: 'Consulta de confirmação', texto: 'O veterinário confirma a gestação e orienta exames, vacinas e remédios permitidos.', destino: 'consultas' },
      { id: 'remedios', dia: 1, titulo: 'Revisar remédios e antiparasitários', texto: 'Alguns produtos não podem ser usados na gestação. Só use o que o veterinário liberar.', destino: 'medicamentos' },
      { id: 'alimentacao', dia: 21, titulo: 'Alimentação da gestação', texto: 'A necessidade de comida muda nas últimas semanas: siga o plano do veterinário.', destino: 'alimentacao' },
      { id: 'peso', dia: 28, titulo: 'Acompanhar o peso', texto: 'Registre o peso toda semana.', destino: 'peso' },
      { id: 'ultrassom', dia: 30, titulo: 'Exame de acompanhamento', texto: 'Faça os exames que o veterinário pedir para saber quantos filhotes esperar.', destino: 'consultas' },
      { id: 'ninho', dia: 50, titulo: 'Preparar o ninho', texto: 'Caixa ou cantinho limpo, aquecido e tranquilo, onde ela já se acostume a ficar.' },
      { id: 'sinais-parto', dia: 55, titulo: 'Sinais do parto e emergência', texto: 'Tenha o contato da clínica 24 h. Trabalho de parto por mais de 1 hora sem nascer filhote, sangramento forte ou fraqueza pedem clínica.', destino: 'sos' },
      { id: 'pos-parto', dia: 65, titulo: 'Consulta pós-parto', texto: 'Mãe e filhotes devem ser avaliados nos primeiros dias depois do parto.', destino: 'consultas' },
    ],
  },
  {
    tipo: 'pos_operatorio',
    nome: 'Pós-operatório',
    resumo: 'Recuperação de cirurgia: remédios, curativo, repouso e retorno.',
    rotuloInicio: 'Quando foi a cirurgia?',
    etapas: [
      { id: 'receita', dia: 0, titulo: 'Cadastrar a receita', texto: 'Cadastre os remédios com os horários prescritos: o PetLive avisa cada dose.', destino: 'medicamentos' },
      { id: 'repouso', dia: 0, titulo: 'Repouso e colar', texto: 'Mantenha o pet em lugar calmo, sem pular ou correr, e com o colar ou roupa cirúrgica se indicado.' },
      { id: 'alimentacao', dia: 0, titulo: 'Comida e água', texto: 'Siga a orientação de jejum e de volta da alimentação passada pela clínica.', destino: 'alimentacao' },
      { id: 'curativo', dia: 1, titulo: 'Observar o corte', texto: 'Olhe o local todos os dias. Marque no mapa corporal e tire foto para comparar.', destino: 'corpo' },
      { id: 'diario', dia: 2, titulo: 'Diário da recuperação', texto: 'Anote apetite, xixi, cocô e energia. Ajuda o veterinário no retorno.', destino: 'diario' },
      { id: 'alerta', dia: 3, titulo: 'Sinais de alerta', texto: 'Sangramento, pus, inchaço forte, febre, vômito ou parar de comer: ligue para a clínica.', destino: 'sos' },
      { id: 'retorno', dia: 10, titulo: 'Retorno e pontos', texto: 'Vá ao retorno na data marcada para avaliar a cicatrização e tirar os pontos, se houver.', destino: 'consultas' },
      { id: 'liberacao', dia: 14, titulo: 'Voltar às atividades', texto: 'Só volte a passeios longos e brincadeiras quando o veterinário liberar.', destino: 'atividades' },
    ],
  },
]

export const jornadaDe = (tipo: string) => JORNADAS.find((j) => j.tipo === tipo) ?? null

/** Jornadas que fazem sentido para o pet (a gestação só para fêmeas não castradas). */
export function jornadasDoPet(pet: { especie: 'cao' | 'gato'; sexo: string | null; castrado: boolean | null }): Jornada[] {
  return JORNADAS.filter((j) => (!j.especies || j.especies.includes(pet.especie)) && (!j.femea || (pet.sexo === 'femea' && pet.castrado !== true)))
}

/** Sugestão pela idade: filhote até 6 meses, adulto a partir de 1 ano (até a fase sênior). */
export function jornadaSugerida(idadeMeses: number | null): TipoJornada | null {
  if (idadeMeses == null) return null
  if (idadeMeses <= 6) return 'filhote'
  if (idadeMeses >= 12 && idadeMeses < 84) return 'adulto'
  return null
}

const p2 = (n: number) => String(n).padStart(2, '0')
/** Soma dias a 'AAAA-MM-DD'. */
export function somarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.split('-').map(Number)
  const data = new Date(Date.UTC(a, m - 1, d + dias))
  return `${data.getUTCFullYear()}-${p2(data.getUTCMonth() + 1)}-${p2(data.getUTCDate())}`
}

export type SituacaoEtapa = 'feita' | 'atrasada' | 'agora' | 'depois'

/**
 * Situação de cada etapa: feita; atrasada (passou da data e não foi feita
 * há mais de 3 dias); agora (a data chegou); depois (ainda não chegou).
 */
export function situacaoDasEtapas(jornada: Jornada, inicio: string, feitos: string[], hoje: string): { etapa: Etapa; data: string; situacao: SituacaoEtapa }[] {
  return [...jornada.etapas]
    .sort((a, b) => a.dia - b.dia)
    .map((etapa) => {
      const data = somarDias(inicio, etapa.dia)
      const situacao: SituacaoEtapa = feitos.includes(etapa.id) ? 'feita' : data > hoje ? 'depois' : somarDias(data, 3) < hoje ? 'atrasada' : 'agora'
      return { etapa, data, situacao }
    })
}

export function progresso(jornada: Jornada, feitos: string[]): { feitas: number; total: number; porcentagem: number } {
  const ids = new Set(jornada.etapas.map((e) => e.id))
  const feitas = feitos.filter((f) => ids.has(f)).length
  const total = jornada.etapas.length
  return { feitas, total, porcentagem: total ? Math.round((feitas / total) * 100) : 0 }
}

/** Rota de cada destino para o pet. */
export function rotaDoDestino(destino: Destino, petId: string, artigo?: string): Href {
  switch (destino) {
    case 'vacina':
      return { pathname: '/pet/[id]/vacina/nova', params: { id: petId } }
    case 'consultas':
      return { pathname: '/pet/[id]/consultas', params: { id: petId } }
    case 'peso':
      return { pathname: '/pet/[id]/peso', params: { id: petId } }
    case 'alimentacao':
      return { pathname: '/pet/[id]/alimentacao', params: { id: petId } }
    case 'medicamentos':
      return { pathname: '/pet/[id]/medicamentos', params: { id: petId } }
    case 'diario':
      return { pathname: '/pet/[id]/diario', params: { id: petId } }
    case 'qr':
      return { pathname: '/pet/[id]/qr', params: { id: petId } }
    case 'lembretes':
      return '/lembretes'
    case 'academy':
      return artigo ? { pathname: '/academy/[id]', params: { id: artigo } } : { pathname: '/academy', params: { pet: petId } }
    case 'comportamento':
      return { pathname: '/pet/[id]/comportamento', params: { id: petId } }
    case 'atividades':
      return { pathname: '/pet/[id]/atividades', params: { id: petId } }
    case 'corpo':
      return { pathname: '/pet/[id]/corpo', params: { id: petId } }
    case 'escore':
      return { pathname: '/pet/[id]/escore', params: { id: petId } }
    case 'sos':
      return '/sos'
  }
}
