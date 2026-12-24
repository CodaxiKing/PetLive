/**
 * Resumo do mês do pet: peso, gastos, passeios, cuidados e o que vence nos
 * próximos 30 dias, comparado com o mês anterior. No plano grátis aparecem os
 * números do mês atual; comparação, gastos, vencimentos e meses anteriores são
 * do Premium. Só organiza o que foi registrado, sem interpretar.
 * Arquivo sem Supabase nem React Native.
 */
import type { Categoria } from '../despesas/categorias'
import type { Passeio } from '../passeios/passeio'

export type LinhasMes = {
  pesos: { peso: number | string; medido_em: string }[]
  vacinas: { nome: string; aplicada_em: string; proxima_dose: string | null }[]
  vermifugos: { produto: string | null; aplicado_em: string; proxima_dose: string | null }[]
  consultas: { motivo: string; realizada_em: string }[]
  doses: { confirmada_em: string | null }[]
  /** Dias com registro no diário de saúde. */
  diario: { data: string }[]
  despesas: { valor_centavos: number; categoria: Categoria; data: string }[]
  passeios: Pick<Passeio, 'id' | 'tutorId' | 'petId' | 'status' | 'inicio' | 'fim' | 'distanciaM' | 'duracaoMs'>[]
}

export type NumerosMes = {
  passeios: number
  distanciaM: number
  vacinas: number
  vermifugos: number
  consultas: number
  doses: number
  diasDiario: number
  gastoCentavos: number
  /** Última pesagem do mês; nulo sem pesagem. */
  peso: number | null
}

export type ResumoMes = {
  mes: string
  atual: NumerosMes
  anterior: NumerosMes
  /** Diferença para a última pesagem antes do mês; nulo quando falta uma das duas. */
  variacaoPeso: number | null
  gastos: { categoria: Categoria; centavos: number }[]
  /** Só no mês atual, do mais próximo ao mais distante. */
  vencimentos: { texto: string; data: string; atrasado: boolean }[]
  vazio: boolean
}

export const MESES_RESUMO = 12
const DIAS_VENCIMENTO = 30
const p2 = (n: number) => String(n).padStart(2, '0')
const diaIso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`

/** 'AAAA-MM' do instante, no horário do aparelho. */
export const mesDe = (instante: number) => diaIso(new Date(instante)).slice(0, 7)

export function somarMes(mes: string, quantos: number): string {
  const [ano, m] = mes.split('-').map(Number)
  return mesDe(new Date(ano!, m! - 1 + quantos, 1).getTime())
}

const NOMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
export function rotuloMes(mes: string): string {
  const [ano, m] = mes.split('-').map(Number)
  return `${NOMES[m! - 1]} de ${ano}`
}

/** Meses oferecidos, do atual para trás, sem passar do mês em que o pet nasceu ou chegou ao app. */
export function mesesDoResumo(pet: { nascimento?: string | null; criado_em?: string | null }, agora: number = Date.now()): string[] {
  const atual = mesDe(agora)
  const origens = [pet.nascimento, pet.criado_em].map((v) => String(v ?? '').slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m) && m <= atual)
  const primeiro = origens.length ? origens.sort()[0]! : atual
  return Array.from({ length: MESES_RESUMO }, (_, i) => somarMes(atual, -i)).filter((m) => m >= primeiro)
}

function numeros(l: LinhasMes, mes: string, c: { petId: string; tutorId: string | null; agora: number }): NumerosMes {
  const hoje = diaIso(new Date(c.agora))
  const noMes = (data: string) => data.slice(0, 7) === mes && data.slice(0, 10) <= hoje
  const vistos = new Set<string>()
  const passeios = l.passeios.filter((p) => {
    if (p.petId !== c.petId || p.tutorId !== c.tutorId || p.status !== 'concluido' || p.fim === null || p.fim < p.inicio || p.fim > c.agora) return false
    if (mesDe(p.fim) !== mes || vistos.has(p.id)) return false
    vistos.add(p.id)
    return true
  })
  const pesos = l.pesos.filter((p) => noMes(p.medido_em) && Number(p.peso) > 0).sort((a, b) => a.medido_em.localeCompare(b.medido_em))
  return {
    passeios: passeios.length,
    distanciaM: passeios.reduce((s, p) => s + Math.max(0, p.distanciaM), 0),
    vacinas: l.vacinas.filter((v) => noMes(v.aplicada_em)).length,
    vermifugos: l.vermifugos.filter((v) => noMes(v.aplicado_em)).length,
    consultas: l.consultas.filter((v) => noMes(v.realizada_em)).length,
    doses: l.doses.filter((d) => d.confirmada_em !== null && new Date(d.confirmada_em).getTime() <= c.agora && mesDe(new Date(d.confirmada_em).getTime()) === mes).length,
    diasDiario: new Set(l.diario.filter((d) => noMes(d.data)).map((d) => d.data)).size,
    gastoCentavos: l.despesas.filter((d) => noMes(d.data)).reduce((s, d) => s + d.valor_centavos, 0),
    peso: pesos.length ? Number(pesos[pesos.length - 1]!.peso) : null,
  }
}

/** A dose mais nova de cada nome é a que vale: reforço já aplicado não aparece como vencido. */
function proximas(linhas: { nome: string; em: string; proxima: string | null }[]): { nome: string; data: string }[] {
  const ultimas = new Map<string, { nome: string; em: string; proxima: string | null }>()
  for (const l of linhas) {
    const chave = l.nome.trim().toLocaleLowerCase('pt-BR')
    const atual = ultimas.get(chave)
    if (!atual || l.em > atual.em) ultimas.set(chave, l)
  }
  return [...ultimas.values()].flatMap((l) => (l.proxima ? [{ nome: l.nome.trim(), data: l.proxima.slice(0, 10) }] : []))
}

export function resumirMes(l: LinhasMes, mes: string, c: { petId: string; tutorId: string | null; agora: number }): ResumoMes {
  const atual = numeros(l, mes, c)
  const anterior = numeros(l, somarMes(mes, -1), c)

  const antes = l.pesos.filter((p) => p.medido_em.slice(0, 7) < mes && Number(p.peso) > 0).sort((a, b) => a.medido_em.localeCompare(b.medido_em)).pop()
  const variacaoPeso = atual.peso !== null && antes ? Math.round((atual.peso - Number(antes.peso)) * 100) / 100 : null

  const hoje = diaIso(new Date(c.agora))
  const porCategoria = new Map<Categoria, number>()
  for (const d of l.despesas) if (d.data.slice(0, 7) === mes && d.data.slice(0, 10) <= hoje) porCategoria.set(d.categoria, (porCategoria.get(d.categoria) ?? 0) + d.valor_centavos)

  const limite = new Date(c.agora)
  limite.setDate(limite.getDate() + DIAS_VENCIMENTO)
  const vencimentos = mes !== mesDe(c.agora)
    ? []
    : [
        ...proximas(l.vacinas.map((v) => ({ nome: v.nome, em: v.aplicada_em, proxima: v.proxima_dose }))).map((v) => ({ texto: `Vacina ${v.nome}`, data: v.data })),
        // Um vermífugo substitui o outro, mesmo com produto diferente.
        ...proximas(l.vermifugos.map((v) => ({ nome: 'Vermífugo', em: v.aplicado_em, proxima: v.proxima_dose }))).map((v) => ({ texto: v.nome, data: v.data })),
        ...l.consultas.filter((v) => v.realizada_em.slice(0, 10) > hoje).map((v) => ({ texto: `Consulta: ${v.motivo}`, data: v.realizada_em.slice(0, 10) })),
      ]
        .filter((v) => v.data <= diaIso(limite))
        .sort((a, b) => a.data.localeCompare(b.data) || a.texto.localeCompare(b.texto, 'pt-BR'))
        .map((v) => ({ ...v, atrasado: v.data < hoje }))

  const { peso, distanciaM: _, ...contagens } = atual
  return {
    mes,
    atual,
    anterior,
    variacaoPeso,
    gastos: [...porCategoria].map(([categoria, centavos]) => ({ categoria, centavos })).sort((a, b) => b.centavos - a.centavos),
    vencimentos,
    vazio: peso === null && vencimentos.length === 0 && Object.values(contagens).every((n) => n === 0),
  }
}

/** "2 a mais que em novembro"; nulo quando o mês anterior não tem o que comparar. */
export function comparar(atual: number, anterior: number, mes: string): string | null {
  if (atual === 0 && anterior === 0) return null
  const nome = rotuloMes(somarMes(mes, -1)).split(' ')[0]!.toLocaleLowerCase('pt-BR')
  if (atual === anterior) return `Igual a ${nome}`
  return `${Math.abs(atual - anterior)} a ${atual > anterior ? 'mais' : 'menos'} que em ${nome}`
}
