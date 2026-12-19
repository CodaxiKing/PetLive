/**
 * Cuidados de hoje: junta o que está previsto para o dia de um pet
 * (lembretes e rotina, doses e refeições) e o histórico do que foi feito.
 * Arquivo sem Supabase nem React Native.
 */

/** O que esta tela precisa de um lembrete (public.reminders). */
export type LembreteDoDia = {
  id: string
  pet_id: string | null
  titulo: string
  /** ISO com horário; o dia é a parte antes do 'T', como no resto do app. */
  proxima_em: string
  ativo: boolean
  rotina_item?: string | null
  responsavel_id?: string | null
}

/** Linha de public.cuidados_feitos. */
export type CuidadoFeito = {
  id: string
  pet_id: string | null
  reminder_id: string | null
  rotina_item: string | null
  titulo: string
  previsto_para: string | null
  feito_em: string
  feito_por: string | null
}

export type CuidadoPendente = {
  lembrete: LembreteDoDia
  /** 'HH:MM' previsto. */
  hora: string
  /** Dias de atraso; 0 quando é de hoje. */
  atrasoDias: number
}

// Avisos que não são um cuidado a marcar: o aniversário e o lembrete do diário
// (que se resolve ao registrar o dia, na tela do diário).
const FORA_DOS_CUIDADOS = ['aniversario', 'diario_saude']

const diaDe = (iso: string) => iso.split('T')[0] ?? iso
const p2 = (n: number) => String(n).padStart(2, '0')

function diasEntre(deIso: string, ateIso: string): number {
  const [a1, m1, d1] = deIso.split('-').map(Number)
  const [a2, m2, d2] = ateIso.split('-').map(Number)
  return Math.round((Date.UTC(a2!, m2! - 1, d2!) - Date.UTC(a1!, m1! - 1, d1!)) / 86_400_000)
}

/**
 * Lembretes do pet que vencem hoje ou estão atrasados, do mais antigo ao
 * mais novo. Avisos que não são um cuidado a fazer ficam de fora.
 */
export function cuidadosPendentes(lembretes: LembreteDoDia[], petId: string, hoje: string): CuidadoPendente[] {
  return lembretes
    .filter((l) => l.ativo && l.pet_id === petId && !FORA_DOS_CUIDADOS.includes(l.rotina_item ?? '') && diaDe(l.proxima_em) <= hoje)
    .sort((a, b) => a.proxima_em.localeCompare(b.proxima_em))
    .map((lembrete) => ({
      lembrete,
      hora: (lembrete.proxima_em.split('T')[1] ?? '').slice(0, 5),
      atrasoDias: diasEntre(diaDe(lembrete.proxima_em), hoje),
    }))
}

/** "Atrasado 1 dia", "Atrasado 3 dias" ou "Hoje às 09:00". */
export function rotuloPendente(c: CuidadoPendente): string {
  if (c.atrasoDias > 0) return `Atrasado ${c.atrasoDias} ${c.atrasoDias === 1 ? 'dia' : 'dias'}`
  return c.hora ? `Hoje às ${c.hora}` : 'Hoje'
}

/** Dia local 'YYYY-MM-DD' de um instante. */
export function diaLocal(instante: string | Date): string {
  const d = typeof instante === 'string' ? new Date(instante) : instante
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}

export function horaLocal(instante: string): string {
  const d = new Date(instante)
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`
}

/** Os cuidados feitos em um dia local, do mais recente ao mais antigo. */
export function feitosNoDia(feitos: CuidadoFeito[], dia: string): CuidadoFeito[] {
  return feitos.filter((f) => diaLocal(f.feito_em) === dia).sort((a, b) => b.feito_em.localeCompare(a.feito_em))
}

export type ContagemHoje = { pendentes: number; feitos: number }

/** Soma as partes do dia (cuidados, doses, refeições). */
export function somarHoje(partes: ContagemHoje[]): ContagemHoje {
  return partes.reduce((s, p) => ({ pendentes: s.pendentes + p.pendentes, feitos: s.feitos + p.feitos }), { pendentes: 0, feitos: 0 })
}

/** "Nada previsto para hoje", "Tudo feito por hoje", "2 de 5 feitos". */
export function resumoHoje({ pendentes, feitos }: ContagemHoje): string {
  const total = pendentes + feitos
  if (total === 0) return 'Nada previsto para hoje'
  if (pendentes === 0) return 'Tudo feito por hoje'
  return `${feitos} de ${total} ${total === 1 ? 'feito' : 'feitos'}`
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "Hoje", "Ontem" ou "12 de dez". */
export function rotuloDia(dia: string, hoje: string): string {
  const diferenca = diasEntre(dia, hoje)
  if (diferenca === 0) return 'Hoje'
  if (diferenca === 1) return 'Ontem'
  const [a, m, d] = dia.split('-').map(Number)
  return `${d} de ${MESES[m! - 1]}${a === Number(hoje.slice(0, 4)) ? '' : ` de ${a}`}`
}

/** Histórico agrupado por dia local, do mais recente ao mais antigo. */
export function agruparPorDia(feitos: CuidadoFeito[]): { dia: string; itens: CuidadoFeito[] }[] {
  const grupos = new Map<string, CuidadoFeito[]>()
  for (const f of [...feitos].sort((a, b) => b.feito_em.localeCompare(a.feito_em))) {
    const dia = diaLocal(f.feito_em)
    grupos.set(dia, [...(grupos.get(dia) ?? []), f])
  }
  return [...grupos.entries()].map(([dia, itens]) => ({ dia, itens }))
}

/** Quantas vezes cada pessoa concluiu um cuidado: [{ autor, vezes }], do maior para o menor. */
export function porPessoa(feitos: CuidadoFeito[]): { autor: string | null; vezes: number }[] {
  const contagem = new Map<string | null, number>()
  for (const f of feitos) contagem.set(f.feito_por, (contagem.get(f.feito_por) ?? 0) + 1)
  return [...contagem.entries()].map(([autor, vezes]) => ({ autor, vezes })).sort((a, b) => b.vezes - a.vezes)
}
