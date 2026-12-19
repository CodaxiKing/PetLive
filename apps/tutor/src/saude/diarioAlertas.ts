/**
 * Alterações relevantes no diário de saúde.
 *
 * As regras só contam o que o tutor registrou ("apetite fora do habitual em
 * 3 dos últimos 5 dias") e sugerem conversar com o veterinário. Não apontam
 * causa nem doença. Os limites abaixo são um ponto de partida e devem ser
 * revisados por um veterinário antes de irem a público.
 * Arquivo sem Supabase nem React Native.
 */
import { INDICADORES, somarDiasIso, type ChaveIndicador, type RegistroDiario } from './diarioRegras'

/** Janela em dias corridos, contando hoje. */
export const JANELA_ALERTA = 5
/** Dias fora do habitual, dentro da janela, para avisar. */
export const DIAS_PARA_ALERTA = 3
/** Dias seguidos sem comer para o aviso mais forte. */
export const DIAS_SEM_COMER = 2
/** Nota de coceira a partir da qual o dia conta como fora do habitual. */
export const COCEIRA_ALTA = 7

export type AlertaDiario = {
  chave: ChaveIndicador | 'sem_comer'
  /** "Apetite fora do habitual em 3 dos últimos 5 dias". */
  titulo: string
  /** O que foi registrado: "Reduzido (2), não comeu (1)". */
  detalhe: string
  /** Aviso mais forte: sugere contato com o veterinário ainda hoje. */
  forte: boolean
}

const minusculo = (texto: string) => texto.toLocaleLowerCase('pt-BR')

function contar(rotulos: string[]): string {
  const contagem = new Map<string, number>()
  for (const r of rotulos) contagem.set(r, (contagem.get(r) ?? 0) + 1)
  const texto = [...contagem.entries()].map(([rotulo, n]) => `${minusculo(rotulo)} (${n})`).join(', ')
  return texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1)
}

/**
 * Alertas a partir dos registros dos últimos dias. Só olha a janela que
 * termina em `hoje`; dias sem registro não contam nem a favor nem contra.
 */
export function alertasDoDiario(registros: RegistroDiario[], hoje: string): AlertaDiario[] {
  const inicio = somarDiasIso(hoje, -(JANELA_ALERTA - 1))
  const janela = registros.filter((r) => r.data >= inicio && r.data <= hoje)
  const porDia = new Map(janela.map((r) => [r.data, r]))
  const alertas: AlertaDiario[] = []

  // Sem comer por dias seguidos, terminando no registro mais recente da janela.
  let semComer = 0
  for (let dia = hoje; dia >= inicio; dia = somarDiasIso(dia, -1)) {
    const r = porDia.get(dia)
    if (!r && dia === hoje) continue
    if (r?.apetite !== 'nao_comeu') break
    semComer++
  }
  if (semComer >= DIAS_SEM_COMER) {
    alertas.push({ chave: 'sem_comer', titulo: `Sem comer há ${semComer} dias seguidos`, detalhe: 'Registrado como "Não comeu" no diário.', forte: true })
  }

  for (const indicador of INDICADORES) {
    const fora = janela.map((r) => indicador.opcoes.find((o) => o.valor === r[indicador.chave])).filter((o) => o?.tom === 'atencao')
    if (fora.length < DIAS_PARA_ALERTA) continue
    if (indicador.chave === 'apetite' && semComer >= DIAS_SEM_COMER && fora.length === semComer) continue
    alertas.push({
      chave: indicador.chave,
      titulo: `${indicador.rotulo} fora do habitual em ${fora.length} dos últimos ${JANELA_ALERTA} dias`,
      detalhe: contar(fora.map((o) => o!.rotulo)),
      forte: false,
    })
  }

  const coceiras = janela.filter((r) => r.coceira != null && r.coceira >= COCEIRA_ALTA)
  if (coceiras.length >= DIAS_PARA_ALERTA) {
    alertas.push({
      chave: 'coceira',
      titulo: `Coceira forte em ${coceiras.length} dos últimos ${JANELA_ALERTA} dias`,
      detalhe: `Notas registradas: ${coceiras.map((r) => `${r.coceira}/10`).join(', ')}`,
      forte: false,
    })
  }
  return alertas
}

/** Orientação mostrada com os alertas. Nunca um diagnóstico. */
export function orientacaoAlertas(alertas: AlertaDiario[]): string {
  if (alertas.some((a) => a.forte)) return 'Ficar sem comer por dias pede atenção rápida. Fale com o veterinário ainda hoje e mostre estes registros.'
  return 'Isto é só o que você registrou, não um diagnóstico. Vale conversar com o veterinário e mostrar os registros.'
}

/* ---------- Lembrete diário do diário ---------- */

/** Item da rotina (public.reminders.rotina_item) do lembrete do diário. */
export const ITEM_LEMBRETE_DIARIO = 'diario_saude'
export const HORARIOS_LEMBRETE_DIARIO = ['08:00', '12:00', '19:00', '21:00'] as const

/**
 * Próximo aviso do diário: hoje no horário escolhido, se ainda não passou
 * e o dia ainda não tem registro; senão, amanhã. `agora` é 'HH:MM' local.
 */
export function proximoLembreteDiario(hoje: string, agora: string, horario: string, jaRegistrouHoje: boolean): string {
  const dia = !jaRegistrouHoje && horario > agora ? hoje : somarDiasIso(hoje, 1)
  return `${dia}T${horario}:00`
}
