import { somarMeses } from '../lib/datas'
import { doPet } from '../pets/artigo'

/** Respostas para "Quando foi a última vacina?". Sem data exata na memória, uma ideia já basta. */
export type RespostaVacina = 'neste_mes' | 'tres_meses' | 'seis_meses' | 'um_ano' | 'data' | 'nao_tomou' | 'nao_sei'

export const RESPOSTAS: { valor: RespostaVacina; rotulo: string }[] = [
  { valor: 'neste_mes', rotulo: 'Neste mês' },
  { valor: 'tres_meses', rotulo: 'Há uns 3 meses' },
  { valor: 'seis_meses', rotulo: 'Há uns 6 meses' },
  { valor: 'um_ano', rotulo: 'Há 1 ano ou mais' },
  { valor: 'data', rotulo: 'Sei a data certa' },
  { valor: 'nao_tomou', rotulo: 'Ainda não tomou' },
  { valor: 'nao_sei', rotulo: 'Não lembro' },
]

const MESES_ATRAS: Partial<Record<RespostaVacina, number>> = { neste_mes: 0, tres_meses: 3, seis_meses: 6 }
/** Quando já pode estar na hora, o aviso vem logo, mas não no mesmo dia. */
const DIAS_LOGO = 3
/** Até esta idade as doses costumam ter poucas semanas entre uma e outra. */
const MESES_FILHOTE = 6

const p2 = (n: number) => String(n).padStart(2, '0')
const campo = (d: Date) => `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`
const somarDias = (d: Date, dias: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + dias)

export type SugestaoLembrete = { titulo: string; /** 'DD/MM/AAAA', como o formulário de lembrete espera. */ data: string; explicacao: string }

type PetDaVacina = { nome: string; sexo?: string | null; nascimento?: string | null }

export function ehFilhote(nascimento: string | null | undefined, hoje: Date): boolean {
  if (!nascimento) return false
  const [a, m, d] = nascimento.split('-').map(Number)
  if (!a || !m || !d) return false
  return somarMeses(new Date(a, m - 1, d), MESES_FILHOTE) > hoje
}

/**
 * O primeiro lembrete a partir da resposta. É um aviso para conversar com o
 * veterinário na época provável, não uma indicação de vacina: por isso não
 * registra dose na carteira nem afirma que está atrasada.
 */
export function sugerirPrimeiroLembrete(resposta: RespostaVacina, pet: PetDaVacina, hoje: Date, dataCerta?: Date): SugestaoLembrete | null {
  const logo = campo(somarDias(hoje, DIAS_LOGO))
  if (resposta === 'nao_tomou') return { titulo: `Marcar a primeira vacina ${doPet(pet)}`, data: logo, explicacao: 'O veterinário diz quais vacinas tomar e quando.' }
  if (resposta === 'nao_sei') return { titulo: `Conferir as vacinas ${doPet(pet)}`, data: logo, explicacao: 'Procure a carteira de vacinação ou pergunte ao veterinário.' }

  const conferir: SugestaoLembrete = { titulo: `Conferir a vacina ${doPet(pet)}`, data: logo, explicacao: 'Já pode estar na hora do reforço. O veterinário confirma.' }
  if (resposta === 'um_ano') return conferir

  const inicio = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  const aplicada = resposta === 'data' ? dataCerta : somarMeses(inicio, -(MESES_ATRAS[resposta] ?? 0))
  if (!aplicada || aplicada > hoje) return null
  const filhote = ehFilhote(pet.nascimento, hoje)
  const proxima = filhote ? somarDias(aplicada, 21) : somarMeses(aplicada, 12)
  // No dia seguinte já conta: menos que isso vira "conferir logo".
  if (proxima <= somarDias(inicio, 1)) return conferir
  return {
    titulo: `Vacina ${doPet(pet)}`,
    data: campo(proxima),
    explicacao: filhote
      ? 'Filhotes costumam tomar as doses com poucas semanas de intervalo. O veterinário confirma a data.'
      : 'Muitas vacinas pedem reforço uma vez por ano. O veterinário confirma a data.',
  }
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** '05/09/2027' -> '5 de setembro de 2027'. */
export function dataEscrita(data: string): string {
  const [d, m, a] = data.split('/').map(Number)
  return `${d} de ${MESES[m - 1]} de ${a}`
}
