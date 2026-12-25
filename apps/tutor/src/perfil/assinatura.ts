import { supabase } from '../lib/supabase';

export type Assinatura = {
  id: string; ciclo: 'mensal' | 'anual'; status: 'em_teste' | 'ativa' | 'pagamento_falhou' | 'cancelando' | 'cancelada' | 'expirada';
  periodo_inicio: string; periodo_fim: string;
  forma_pagamento: 'pix' | 'cartao' | 'loja_apps' | null;
  valor_centavos: number | null; moeda: 'BRL'; provedor: 'asaas' | 'google_play' | 'app_store';
};
/** gestao_disponivel: o cancelamento é feito pelo PetLive (assinatura no Asaas); pela loja de apps, não. */
/** cortesia_ate: Premium dado pela equipe, sem cobrança, até esta data. */
export type MinhaAssinatura = { plano: 'gratis' | 'premium'; assinatura: Assinatura | null; gestao_disponivel: boolean; cortesia_ate?: string | null };
const estados = { em_teste: 'Em teste', ativa: 'Ativa', pagamento_falhou: 'Pagamento pendente', cancelando: 'Cancelamento agendado', cancelada: 'Cancelada', expirada: 'Expirada' };

export function lerAssinatura(valor: unknown): MinhaAssinatura {
  if (!valor || typeof valor !== 'object') throw new Error('Resposta de assinatura inválida.');
  const bruto = valor as Omit<MinhaAssinatura, 'gestao_disponivel' | 'cortesia_ate'> & { gestao_disponivel: boolean | null; cortesia_ate?: unknown };
  // Sem contrato nenhum o servidor devolvia null aqui; isso é "sem gestão", não erro.
  if (bruto.gestao_disponivel !== null && typeof bruto.gestao_disponivel !== 'boolean') throw new Error('Resposta de assinatura inválida.');
  const r: MinhaAssinatura = { ...bruto, gestao_disponivel: bruto.gestao_disponivel === true,
    cortesia_ate: typeof bruto.cortesia_ate === 'string' && Number.isFinite(Date.parse(bruto.cortesia_ate)) ? bruto.cortesia_ate : null };
  if (!['gratis', 'premium'].includes(r.plano)) throw new Error('Resposta de assinatura inválida.');
  const a = r.assinatura;
  if (a !== null && (!a || typeof a.id !== 'string' || !['mensal', 'anual'].includes(a.ciclo)
    || !Object.hasOwn(estados, a.status) || !['asaas', 'google_play', 'app_store'].includes(a.provedor)
    || ![null, 'pix', 'cartao', 'loja_apps'].includes(a.forma_pagamento)
    || a.moeda !== 'BRL' || (a.valor_centavos !== null && (!Number.isSafeInteger(a.valor_centavos) || a.valor_centavos < 0))
    || !Number.isFinite(Date.parse(a.periodo_inicio)) || !Number.isFinite(Date.parse(a.periodo_fim))
    || Date.parse(a.periodo_inicio) >= Date.parse(a.periodo_fim))) throw new Error('Dados da assinatura indisponíveis.');
  return r;
}

/** Data da cortesia quando é ela que libera o Premium: uma assinatura vigente vem primeiro. */
export function cortesiaAte(m: MinhaAssinatura, agora = Date.now()): string | null {
  const a = m.assinatura;
  if (m.plano !== 'premium' || !m.cortesia_ate || Date.parse(m.cortesia_ate) <= agora) return null;
  if (a && !['cancelada', 'expirada'].includes(a.status) && Date.parse(a.periodo_fim) > agora) return null;
  return new Date(m.cortesia_ate).toLocaleDateString('pt-BR');
}

export function resumoAssinatura(a: Assinatura, agora = Date.now()) {
  const fim = new Date(a.periodo_fim);
  const data = fim.toLocaleDateString('pt-BR');
  const vencida = fim.getTime() <= agora;
  let periodo: string;
  if (vencida) periodo = `Período encerrado em ${data}`;
  else if (a.status === 'cancelando') periodo = `Cancelamento agendado para ${data}. O período já pago é preservado.`;
  else if (a.status === 'cancelada' || a.status === 'expirada') periodo = `Último período informado: até ${data}`;
  else if (a.status === 'em_teste') periodo = `Teste até ${data}`;
  else if (a.status === 'pagamento_falhou') periodo = `Pagamento pendente. Fim do período registrado: ${data}`;
  else periodo = `Próxima renovação prevista: ${data}`;
  return {
    status: vencida && ['em_teste', 'ativa', 'cancelando', 'pagamento_falhou'].includes(a.status) ? 'Período encerrado' : estados[a.status],
    periodo,
    pagamento: a.forma_pagamento === 'pix' ? 'Pix' : a.forma_pagamento === 'cartao' ? 'Cartão' : a.forma_pagamento === 'loja_apps' ? 'Loja de aplicativos' : 'Não informado',
    valor: a.valor_centavos === null ? 'Valor não informado' : (a.valor_centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
  };
}

/** Pode cancelar pelo app: assinatura do PetLive, vigente e ainda renovando. */
export function podeCancelar(m: MinhaAssinatura, agora = Date.now()): boolean {
  const a = m.assinatura;
  return m.gestao_disponivel && !!a && ['em_teste', 'ativa', 'pagamento_falhou'].includes(a.status) && Date.parse(a.periodo_fim) > agora;
}

/** Cancelamento agendado pelo app, ainda dentro do período: dá para manter o Premium. */
export function podeManter(m: MinhaAssinatura, agora = Date.now()): boolean {
  const a = m.assinatura;
  return m.gestao_disponivel && !!a && a.status === 'cancelando' && Date.parse(a.periodo_fim) > agora;
}

/** Agenda o cancelamento e para a recorrência no pagamento (função subscription-cancel). */
export async function cancelarAssinatura(motivo: string | null): Promise<{ periodo_fim: string }> {
  const { data, error } = await supabase.functions.invoke<{ periodo_fim: string }>('subscription-cancel', { body: { motivo } });
  if (error) {
    const contexto = (error as { context?: Response }).context;
    const corpo: { mensagem?: string } = contexto ? await contexto.json().catch(() => ({})) : {};
    throw new Error(corpo.mensagem ?? 'Não deu para cancelar agora. Confira a internet e tente de novo.');
  }
  return data as { periodo_fim: string };
}

export async function reativarAssinatura(): Promise<void> {
  const { error } = await supabase.rpc('assinatura_reativar');
  if (error) throw new Error(error.message);
}
