import { Linking, NativeModules, Platform } from 'react-native'
import type { PurchasesPackage } from 'react-native-purchases'

/**
 * Assinatura do Premium pela loja de apps (Google Play e App Store), via
 * RevenueCat. É o único jeito de assinar: a Apple e o Google exigem a compra
 * pela loja para assinatura digital. O servidor fica sabendo pelo webhook
 * (revenuecat-webhook) e libera o Premium da conta.
 *
 * O SDK é nativo: num app instalado antes dele (atualização pelo ar) ou sem as
 * chaves configuradas, a tela mostra que a assinatura vem com a versão da loja,
 * em vez de fechar o app.
 */
const CHAVE = Platform.select({
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
})
/** Direito (entitlement) configurado no RevenueCat para o Premium. */
export const DIREITO_PREMIUM = 'premium'

type Purchases = typeof import('react-native-purchases').default
let sdk: Purchases | null = null
let usuarioConfigurado: string | null = null

function carregar(): Purchases | null {
  if (sdk) return sdk
  if (!CHAVE || !NativeModules.RNPurchases) return null
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    sdk = (require('react-native-purchases') as typeof import('react-native-purchases')).default
  } catch {
    sdk = null
  }
  return sdk
}

/** A loja está pronta para vender neste aparelho? */
export function lojaDisponivel(): boolean {
  return carregar() !== null
}

/** Liga o SDK com a conta do PetLive (o webhook usa este id para achar o tutor). */
async function preparar(tutorId: string): Promise<Purchases> {
  const p = carregar()
  if (!p) throw new Error('A assinatura chega com a próxima versão do app na loja.')
  if (!usuarioConfigurado) {
    p.configure({ apiKey: CHAVE as string, appUserID: tutorId })
    usuarioConfigurado = tutorId
  } else if (usuarioConfigurado !== tutorId) {
    await p.logIn(tutorId)
    usuarioConfigurado = tutorId
  }
  return p
}

export type OfertaLoja = {
  pacote: PurchasesPackage
  ciclo: 'mensal' | 'anual'
  /** Preço do período, já na moeda e no formato da loja ("R$ 19,90"). */
  preco: string
  /** Valor numérico do período, para comparar os planos. */
  valor: number
  /** No anual, quanto sai por mês, quando a loja informa. */
  porMes: string | null
  temTeste: boolean
}

function oferta(pacote: PurchasesPackage, ciclo: OfertaLoja['ciclo']): OfertaLoja {
  const produto = pacote.product
  const teste = produto.introPrice?.price === 0 || Boolean(produto.defaultOption?.freePhase)
  return { pacote, ciclo, preco: produto.priceString, valor: produto.price, porMes: ciclo === 'anual' ? produto.pricePerMonthString ?? null : null, temTeste: teste }
}

/**
 * Planos que a loja oferece, o mensal primeiro. O anual só aparece quando
 * existe o produto anual na oferta atual do RevenueCat.
 */
export async function ofertasDaLoja(tutorId: string): Promise<OfertaLoja[]> {
  const p = await preparar(tutorId)
  const atual = (await p.getOfferings()).current
  if (!atual) return []
  const mensal = atual.monthly ?? atual.availablePackages.find((x) => x !== atual.annual) ?? null
  return [...(mensal ? [oferta(mensal, 'mensal')] : []), ...(atual.annual ? [oferta(atual.annual, 'anual')] : [])]
}

/** Quanto o anual economiza sobre 12 meses do mensal, em % inteiro (0 quando não compensa ou falta um dos dois). */
export function economiaAnual(ofertas: OfertaLoja[]): number {
  const mensal = ofertas.find((o) => o.ciclo === 'mensal'), anual = ofertas.find((o) => o.ciclo === 'anual')
  if (!mensal || !anual || mensal.valor <= 0) return 0
  return Math.max(0, Math.round((1 - anual.valor / (mensal.valor * 12)) * 100))
}

/** Abre a compra da loja. "cancelado" quando o tutor fecha a tela da loja. */
export async function comprarNaLoja(tutorId: string, oferta: OfertaLoja): Promise<'premium' | 'cancelado' | 'pendente'> {
  const p = await preparar(tutorId)
  try {
    const { customerInfo } = await p.purchasePackage(oferta.pacote)
    return customerInfo.entitlements.active[DIREITO_PREMIUM] ? 'premium' : 'pendente'
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return 'cancelado'
    throw e
  }
}

/** Restaurar compra (trocou de aparelho ou reinstalou). A Apple exige este botão. */
export async function restaurarNaLoja(tutorId: string): Promise<boolean> {
  const p = await preparar(tutorId)
  const info = await p.restorePurchases()
  return Boolean(info.entitlements.active[DIREITO_PREMIUM])
}

/** Cancelar e trocar de plano ficam na loja: abre a página de assinaturas dela. */
export function gerenciarNaLoja(provedor: 'google_play' | 'app_store' = Platform.OS === 'ios' ? 'app_store' : 'google_play'): void {
  const url = provedor === 'app_store' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions'
  Linking.openURL(url).catch(() => undefined)
}

/** "Google Play" ou "App Store", para os textos da tela. */
export const NOME_LOJA = Platform.OS === 'ios' ? 'App Store' : 'Google Play'
