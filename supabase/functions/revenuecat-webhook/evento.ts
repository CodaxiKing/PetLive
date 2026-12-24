/**
 * Traduz um evento do RevenueCat para a assinatura do PetLive. Puro, para
 * testar sem rede. https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields
 */
export type EventoRevenueCat = {
  type?: string;
  app_user_id?: string;
  original_app_user_id?: string;
  store?: string;
  period_type?: string;
  product_id?: string | null;
  original_transaction_id?: string | null;
  transaction_id?: string | null;
  purchased_at_ms?: number | null;
  expiration_at_ms?: number | null;
  event_timestamp_ms?: number;
  price_in_purchased_currency?: number | null;
  currency?: string | null;
  environment?: string;
  cancel_reason?: string | null;
  expiration_reason?: string | null;
  tax_percentage?: number | null;
  commission_percentage?: number | null;
};

export type Assinatura = {
  tutor: string;
  provedor: 'google_play' | 'app_store';
  referencia: string;
  status: 'em_teste' | 'ativa' | 'pagamento_falhou' | 'cancelando' | 'expirada';
  inicio: string;
  fim: string;
  valorCentavos: number | null;
  eventoEm: string;
  /** Ciclo pelo produto da loja; null quando o nome do produto não diz. */
  ciclo: 'mensal' | 'anual' | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOJAS: Record<string, Assinatura['provedor']> = { PLAY_STORE: 'google_play', APP_STORE: 'app_store' };
export const provedorDaLoja = (loja: string | undefined): Assinatura['provedor'] | undefined => LOJAS[loja ?? ''];
// Produtos da loja trazem o ciclo no identificador (ex.: premium_anual, premium_mensal:base, premium.yearly).
const cicloDoProduto = (id: string | null | undefined): Assinatura['ciclo'] =>
  !id ? null : /anual|annual|year|12m/i.test(id) ? 'anual' : /mensal|month|1m/i.test(id) ? 'mensal' : null;
const ATIVAM = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE', 'UNCANCELLATION', 'SUBSCRIPTION_EXTENDED', 'TEMPORARY_ENTITLEMENT_GRANT']);

const COBRAM = new Set(['INITIAL_PURCHASE', 'RENEWAL']);
const centavosEmReais = (e: EventoRevenueCat) =>
  e.currency === 'BRL' && typeof e.price_in_purchased_currency === 'number' ? Math.round(e.price_in_purchased_currency * 100) : null;

/** null quando o evento não muda a assinatura (teste do painel, loja desconhecida, usuário anônimo). */
export function traduzirEvento(e: EventoRevenueCat): Assinatura | null {
  const tipo = e.type ?? '';
  let status: Assinatura['status'];
  if (ATIVAM.has(tipo)) status = e.period_type === 'TRIAL' ? 'em_teste' : 'ativa';
  // Cobrança recusada também chega como CANCELLATION; ninguém pediu para cancelar.
  else if (tipo === 'CANCELLATION') status = e.cancel_reason === 'BILLING_ERROR' ? 'pagamento_falhou' : 'cancelando';
  else if (tipo === 'BILLING_ISSUE') status = 'pagamento_falhou';
  else if (tipo === 'EXPIRATION') status = 'expirada';
  else return null;

  // O app entra no RevenueCat com o id da conta do PetLive; sem ele, não há a quem dar o Premium.
  const tutor = [e.app_user_id, e.original_app_user_id].find((id) => id && UUID.test(id));
  const provedor = LOJAS[e.store ?? ''];
  const referencia = e.original_transaction_id || e.transaction_id;
  if (!tutor || !provedor || !referencia || !e.expiration_at_ms) return null;

  const agora = e.event_timestamp_ms ?? Date.now();
  return {
    tutor,
    provedor,
    referencia,
    status,
    inicio: new Date(e.purchased_at_ms ?? agora).toISOString(),
    fim: new Date(e.expiration_at_ms).toISOString(),
    // Só compra e renovação trazem o preço do plano: cancelamento vem com zero e reembolso, negativo.
    valorCentavos: COBRAM.has(tipo) ? centavosEmReais(e) : null,
    eventoEm: new Date(agora).toISOString(),
    ciclo: cicloDoProduto(e.product_id),
  };
}

export type Financeiro = {
  sandbox: boolean;
  /** Por que cancelou ou encerrou, em texto para o painel admin. */
  motivo: string | null;
  /** Dinheiro que entrou ou, negativo, voltou para o tutor. null quando o evento não mexe com dinheiro. */
  pagamento: { transacao: string; valorCentavos: number; liquidoCentavos: number | null; pagoEm: string; descricao: string } | null;
};

const MOTIVOS: Record<string, string> = {
  UNSUBSCRIBE: 'Cancelou na loja',
  BILLING_ERROR: 'A loja não conseguiu cobrar',
  DEVELOPER_INITIATED: 'Cancelada pela equipe',
  PRICE_INCREASE: 'Não aceitou o novo preço',
  CUSTOMER_SUPPORT: 'Pediu reembolso',
  SUBSCRIPTION_PAUSED: 'Pausou a assinatura',
};

/** A parte do dinheiro do evento. Percentuais do RevenueCat são estimativas (0,15 = 15%). */
export function traduzirFinanceiro(e: EventoRevenueCat): Financeiro {
  const tipo = e.type ?? '';
  const valor = centavosEmReais(e);
  const cobranca = COBRAM.has(tipo) && valor !== null && valor > 0;
  const reembolso = tipo === 'CANCELLATION' && valor !== null && valor < 0;
  const desfeito = tipo === 'REFUND_REVERSED' && valor !== null && valor > 0;
  let pagamento: Financeiro['pagamento'] = null;
  if (valor !== null && e.transaction_id && (cobranca || reembolso || desfeito)) {
    const ciclo = cicloDoProduto(e.product_id);
    const plano = ciclo ? `Premium ${ciclo}` : 'Premium';
    const quando = (cobranca ? e.purchased_at_ms : null) ?? e.event_timestamp_ms ?? Date.now();
    pagamento = {
      // O reembolso repete a transação da compra; o sufixo deixa os dois lançamentos lado a lado.
      transacao: e.transaction_id + (reembolso ? ':reembolso' : desfeito ? ':reembolso-desfeito' : ''),
      valorCentavos: valor,
      liquidoCentavos: typeof e.commission_percentage === 'number'
        ? Math.round(valor * (1 - e.commission_percentage - (e.tax_percentage ?? 0))) : null,
      pagoEm: new Date(quando).toISOString(),
      descricao: reembolso ? `Reembolso do ${plano}` : desfeito ? `Reembolso desfeito do ${plano}` : tipo === 'RENEWAL' ? `Renovação do ${plano}` : `Compra do ${plano}`,
    };
  }
  return { sandbox: e.environment === 'SANDBOX', motivo: MOTIVOS[e.cancel_reason ?? e.expiration_reason ?? ''] ?? null, pagamento };
}
