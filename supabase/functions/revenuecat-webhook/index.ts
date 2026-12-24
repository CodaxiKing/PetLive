// PetLive: recebe do RevenueCat os eventos da assinatura Premium feita na
// Google Play ou na App Store (BUSINESS.md 5.13) e liga ou desliga o Premium.
// Sem sessão de usuário (verify_jwt = false): a autenticidade vem do cabeçalho
// Authorization configurado no painel do RevenueCat (REVENUECAT_WEBHOOK_AUTH).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { provedorDaLoja, traduzirEvento, traduzirFinanceiro, type EventoRevenueCat } from './evento.ts';
import { chaveServico } from '../_shared/chaves.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Use POST.', { status: 405 });
  const segredo = Deno.env.get('REVENUECAT_WEBHOOK_AUTH') ?? '';
  if (!segredo || req.headers.get('Authorization') !== segredo) return new Response('nao autorizado', { status: 401 });

  let corpo: { event?: EventoRevenueCat };
  try {
    corpo = await req.json();
  } catch {
    return new Response('corpo inválido', { status: 400 });
  }
  const evento = corpo.event ?? {};
  const a = traduzirEvento(evento);
  const f = traduzirFinanceiro(evento);
  const provedor = a?.provedor ?? provedorDaLoja(evento.store);
  const referencia = a?.referencia ?? evento.original_transaction_id ?? evento.transaction_id;
  // Reembolso desfeito não muda a assinatura, mas devolve dinheiro.
  if (!a && !(f.pagamento && provedor && referencia)) return Response.json({ ok: true, ignorado: true });

  const servico = createClient(Deno.env.get('SUPABASE_URL') ?? '', chaveServico(), { auth: { persistSession: false } });
  let resposta: unknown = { ok: true };
  if (a) {
    const { data, error } = await servico.rpc('assinatura_loja_evento', {
      p_tutor: a.tutor, p_provedor: a.provedor, p_referencia: a.referencia, p_status: a.status,
      p_inicio: a.inicio, p_fim: a.fim, p_valor_centavos: a.valorCentavos, p_evento_em: a.eventoEm, p_ciclo: a.ciclo,
    });
    // Erro devolve 500 para o RevenueCat tentar de novo mais tarde.
    if (error) return new Response('erro ao registrar', { status: 500 });
    resposta = data;
  }
  // Depois do evento, para achar a assinatura já criada. Repetir não lança o dinheiro duas vezes.
  const { error: erroFinanceiro } = await servico.rpc('assinatura_loja_financeiro', {
    p_provedor: provedor, p_referencia: referencia, p_evento_em: a?.eventoEm ?? f.pagamento?.pagoEm, p_sandbox: f.sandbox, p_motivo: f.motivo,
    p_tutor: a?.tutor ?? null, p_transacao: f.pagamento?.transacao ?? null, p_valor_centavos: f.pagamento?.valorCentavos ?? null,
    p_liquido_centavos: f.pagamento?.liquidoCentavos ?? null, p_pago_em: f.pagamento?.pagoEm ?? null, p_descricao: f.pagamento?.descricao ?? null,
  });
  if (erroFinanceiro) return new Response('erro ao lançar o pagamento', { status: 500 });
  return Response.json(resposta);
});
