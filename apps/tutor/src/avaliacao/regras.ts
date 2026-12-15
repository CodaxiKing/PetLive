/**
 * Quando pedir a avaliação do app na loja. Só regras, sem tela nem
 * armazenamento, para dar para testar.
 *
 * A ideia: pedir pouco, depois de algo que deu certo, e nunca insistir.
 * A App Store mostra a janela no máximo 3 vezes em 365 dias e a Play Store
 * também limita por conta própria; estes limites ficam abaixo disso.
 */

/** Dias de uso antes do primeiro pedido. */
export const DIAS_DE_USO_MINIMOS = 7
/** Momentos positivos (cuidado concluído, dia registrado) antes de pedir. */
export const MOMENTOS_MINIMOS = 5
/** Intervalo entre um pedido e o seguinte. */
export const DIAS_ENTRE_PEDIDOS = 120
/** Depois disso o app não pede mais sozinho. */
export const MAXIMO_DE_PEDIDOS = 3

export type EstadoAvaliacao = {
  /** Primeiro dia em que o app contou um momento positivo (aaaa-mm-dd). */
  primeiroUso: string | null
  /** Momentos positivos desde o último pedido. */
  momentos: number
  /** Dia do último pedido (aaaa-mm-dd). */
  ultimoPedido: string | null
  pedidos: number
  /** O tutor abriu a página da loja pelo Perfil: não pedir de novo. */
  abriuLoja: boolean
}

export const ESTADO_INICIAL: EstadoAvaliacao = { primeiroUso: null, momentos: 0, ultimoPedido: null, pedidos: 0, abriuLoja: false }

function diasEntre(deIso: string, ateIso: string): number {
  const [a1, m1, d1] = deIso.split('-').map(Number)
  const [a2, m2, d2] = ateIso.split('-').map(Number)
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000)
}

/** Lê o que estava guardado, aceitando lixo ou versões antigas. */
export function lerEstado(bruto: string | null): EstadoAvaliacao {
  if (!bruto) return ESTADO_INICIAL
  try {
    const v = JSON.parse(bruto) as Partial<EstadoAvaliacao> | null
    if (!v || typeof v !== 'object') return ESTADO_INICIAL
    const data = (x: unknown) => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null)
    const inteiro = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.floor(x) : 0)
    return { primeiroUso: data(v.primeiroUso), momentos: inteiro(v.momentos), ultimoPedido: data(v.ultimoPedido), pedidos: inteiro(v.pedidos), abriuLoja: v.abriuLoja === true }
  } catch {
    return ESTADO_INICIAL
  }
}

/** Conta mais um momento positivo. */
export function contarMomento(estado: EstadoAvaliacao, hoje: string): EstadoAvaliacao {
  return { ...estado, primeiroUso: estado.primeiroUso ?? hoje, momentos: estado.momentos + 1 }
}

/** É hora de pedir a avaliação? */
export function devePedir(estado: EstadoAvaliacao, hoje: string): boolean {
  if (estado.abriuLoja || estado.pedidos >= MAXIMO_DE_PEDIDOS) return false
  if (!estado.primeiroUso || diasEntre(estado.primeiroUso, hoje) < DIAS_DE_USO_MINIMOS) return false
  if (estado.momentos < MOMENTOS_MINIMOS) return false
  if (estado.ultimoPedido && diasEntre(estado.ultimoPedido, hoje) < DIAS_ENTRE_PEDIDOS) return false
  return true
}

/** Depois de pedir: zera a contagem e guarda o dia. */
export function aposPedir(estado: EstadoAvaliacao, hoje: string): EstadoAvaliacao {
  return { ...estado, momentos: 0, ultimoPedido: hoje, pedidos: estado.pedidos + 1 }
}

/**
 * Endereço da página do app na loja. No Android o pacote basta; no iPhone é
 * preciso o endereço cadastrado em app.json (ios.appStoreUrl), que só existe
 * depois de o app estar na App Store.
 */
export function enderecoDaLoja(plataforma: string, configurado: string | null, pacoteAndroid: string | null): string | null {
  if (plataforma === 'ios') {
    if (!configurado) return null
    return `${configurado}${configurado.includes('?') ? '&' : '?'}action=write-review`
  }
  if (plataforma === 'android') {
    if (configurado) return configurado
    return pacoteAndroid ? `https://play.google.com/store/apps/details?id=${encodeURIComponent(pacoteAndroid)}&showAllReviews=true` : null
  }
  return null
}
