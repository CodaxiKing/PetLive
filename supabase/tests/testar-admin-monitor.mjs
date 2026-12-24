// Painel financeiro: do evento da loja até os números do admin, com reembolso,
// compra de teste, aviso repetido e permissão por papel.
// Rode com: node supabase/tests/testar-admin-monitor.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';
import { traduzirEvento, traduzirFinanceiro } from '../functions/revenuecat-webhook/evento.ts';

const db = await montarBanco();
const id = (n) => `5c000000-0000-4000-8000-00000000000${n}`;
const [equipe, ana, bia, caio, davi, eva] = [1, 2, 3, 4, 5, 6].map(id);
const dia = 86400000;
const um = (sql, args = []) => db.query(sql, args).then((r) => r.rows[0]?.r);

// O mesmo que a revenuecat-webhook faz com cada evento.
let relogio = Date.now() - 20 * dia;
async function loja(tutor, type, extra = {}) {
  const e = { type, app_user_id: tutor, store: 'PLAY_STORE', environment: 'PRODUCTION', original_transaction_id: 'GPA.' + tutor.slice(-1), transaction_id: 'GPA.' + tutor.slice(-1) + '..' + relogio,
    product_id: 'premium_mensal', period_type: 'NORMAL', purchased_at_ms: relogio, expiration_at_ms: Date.now() + 15 * dia, event_timestamp_ms: relogio,
    price_in_purchased_currency: 0, currency: 'BRL', commission_percentage: 0.15, tax_percentage: 0, ...extra };
  relogio += 60000;
  await entrar(db, null, 'service_role');
  const a = traduzirEvento(e), f = traduzirFinanceiro(e);
  await db.query('select public.assinatura_loja_evento($1,$2,$3,$4,$5,$6,$7,$8,$9)', [a.tutor, a.provedor, a.referencia, a.status, a.inicio, a.fim, a.valorCentavos, a.eventoEm, a.ciclo]);
  return um('select public.assinatura_loja_financeiro($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) r', [a.provedor, a.referencia, a.eventoEm, f.sandbox, f.motivo, a.tutor,
    f.pagamento?.transacao ?? null, f.pagamento?.valorCentavos ?? null, f.pagamento?.liquidoCentavos ?? null, f.pagamento?.pagoEm ?? null, f.pagamento?.descricao ?? null]);
}
async function papel(p, aal = 'aal2') {
  await db.exec(`reset role; delete from public.admin_members; select set_config('teste.aal', '${aal}', false);`);
  if (p) await db.query('insert into public.admin_members (user_id, papel) values ($1, $2)', [equipe, p]);
  await entrar(db, equipe);
}
try {
  await db.exec("create or replace function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('aal', current_setting('teste.aal', true))$$;");
  for (const [u, nome] of [[equipe, 'Equipe'], [ana, 'Ana'], [bia, 'Bia'], [caio, 'Caio'], [davi, 'Davi'], [eva, 'Eva']]) {
    await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [u, nome.toLowerCase() + '@example.test', JSON.stringify({ name: nome })]);
  }
  const real = { price_in_purchased_currency: 19.9 };

  // Ana: teste, cobrança e renovação. O mesmo aviso duas vezes lança uma vez só.
  await loja(ana, 'INITIAL_PURCHASE', { period_type: 'TRIAL', expiration_at_ms: Date.now() + dia });
  assert.equal((await loja(ana, 'RENEWAL', { ...real, transaction_id: 'T1' })).lancou, true);
  assert.equal((await loja(ana, 'RENEWAL', { ...real, transaction_id: 'T1' })).lancou, false);
  // Bia: anual, pagamento falhou (a loja manda dois avisos) e continua no prazo.
  await loja(bia, 'INITIAL_PURCHASE', { price_in_purchased_currency: 120, product_id: 'premium_anual' });
  await loja(bia, 'BILLING_ISSUE', { product_id: 'premium_anual' });
  await loja(bia, 'CANCELLATION', { product_id: 'premium_anual', cancel_reason: 'BILLING_ERROR' });
  // Caio: pagou, pediu reembolso e saiu.
  await loja(caio, 'INITIAL_PURCHASE', real);
  await loja(caio, 'CANCELLATION', { price_in_purchased_currency: -19.9, cancel_reason: 'CUSTOMER_SUPPORT' });
  await loja(caio, 'EXPIRATION', { expiration_at_ms: Date.now() - dia, expiration_reason: 'CUSTOMER_SUPPORT' });
  // Davi: compra de teste da loja, não é dinheiro.
  assert.equal((await loja(davi, 'INITIAL_PURCHASE', { ...real, environment: 'SANDBOX' })).lancou, false);
  // Eva: pagou e cancelou, com acesso até o fim do período. O preço do contrato não pode zerar.
  await loja(eva, 'INITIAL_PURCHASE', real);
  await loja(eva, 'CANCELLATION', { cancel_reason: 'UNSUBSCRIBE' });

  await papel('financeiro');
  const m = await um('select public.admin_monitor(30) r');
  assert.deepEqual(m.agora.ativas, { n: 1, mensal: 1990 });
  assert.deepEqual(m.agora.falhou, { n: 1, mensal: 1000 }, 'anual de R$ 120 vale R$ 10 por mês');
  assert.deepEqual(m.agora.cancelando, { n: 1, mensal: 1990 });
  assert.equal(m.agora.em_teste.n, 0);
  assert.equal(m.compras_de_teste, 1);
  assert.deepEqual([m.periodo.recebido, m.periodo.pagamentos, m.periodo.estornado, m.periodo.estornos], [1990 * 3 + 12000, 4, 1990, 1]);
  assert.equal(m.periodo.liquido, 1692 * 3 + 10200 - 1691);
  assert.deepEqual([m.movimento.entraram, m.movimento.sairam, m.movimento.saiu_mensal, m.movimento.testes, m.movimento.falharam, m.movimento.cancelaram], [4, 1, 1990, 1, 1, 2]);
  assert.equal(m.serie.length, 30);
  for (const c of ['recebido', 'estornado']) assert.equal(m.serie.reduce((s, x) => s + x[c], 0), m.periodo[c], 'o gráfico soma o mesmo que o total');
  assert.equal(m.serie.reduce((s, x) => s + x.entraram, 0), 4);
  for (const d of [7, 90, 365]) {
    const x = await um('select public.admin_monitor($1) r', [d]);
    assert.equal(x.serie.reduce((s, y) => s + y.recebido, 0), x.periodo.recebido);
  }
  assert.equal((await um('select public.admin_monitor(7) r')).anterior.recebido, 0);

  const mov = await um('select public.admin_movimentos() r');
  assert.deepEqual(mov.grupos, { entradas: 4, estornos: 1, falhas: 1, saidas: 3, testes: 1 });
  assert.equal(mov.total, 10);
  assert.equal(JSON.stringify(mov).includes('GPA.'), false, 'a referência da loja não vai para a tela');
  const saidas = await um("select public.admin_movimentos(30, 'saidas') r");
  assert.deepEqual(saidas.itens.map((i) => [i.tutor, i.tipo, i.motivo]), [['Eva', 'cancelou', 'Cancelou na loja'], ['Caio', 'encerrou', 'Pediu reembolso'], ['Caio', 'cancelou', 'Pediu reembolso']]);

  const lista = await um('select public.admin_assinaturas() r');
  assert.equal(lista.total, 5);
  assert.equal(lista.resumo.ativas, 1);
  assert.equal(lista.mensal.cancelando, 1990);
  assert.equal(lista.itens.find((i) => i.nome === 'Eva').cancelamento_motivo, 'Cancelou na loja');
  assert.equal(lista.itens.find((i) => i.nome === 'Ana').cancelamento_motivo, null);
  assert.equal(lista.compras_de_teste, 1);
  assert.equal(lista.itens.find((i) => i.nome === 'Davi').sandbox, true);

  // Período vencido sem aviso da loja aparece como alerta, não como ativa.
  await db.exec('reset role');
  await db.query("update public.subscriptions set periodo_inicio = now() - interval '40 days', periodo_fim = now() - interval '3 days' where tutor_id = $1", [ana]);
  await papel('leitura');
  const v = await um('select public.admin_monitor() r');
  assert.deepEqual([v.agora.ativas.n, v.agora.sem_aviso], [0, 1]);

  // Conta apagada: o dinheiro fica, sem o nome.
  await db.exec('reset role');
  await db.query('delete from auth.users where id = $1', [bia]);
  await papel('super');
  const depois = await um("select public.admin_movimentos(30, 'entradas') r");
  assert.equal(depois.total, 4);
  assert.equal(depois.itens.filter((i) => i.tutor === null).length, 1);

  await assert.rejects(um('select public.admin_monitor(31) r'), /Período inválido/);
  await assert.rejects(um("select public.admin_movimentos(30, 'x') r"), /Grupo inválido/);
  await assert.rejects(um("select public.assinatura_loja_financeiro('google_play', 'x', now(), false) r"), /permission denied/);
  await assert.rejects(db.query('select * from public.assinatura_eventos'), /permission denied/);
  for (const p of [null, 'suporte', 'moderacao', 'marketing']) {
    await papel(p);
    await assert.rejects(um('select public.admin_monitor() r'), /equipe|função/);
    await assert.rejects(um('select public.admin_movimentos() r'), /equipe|função/);
  }
  await papel('super', 'aal1');
  await assert.rejects(um('select public.admin_monitor() r'), /duas etapas/);
  await entrar(db, null, 'anon');
  await assert.rejects(um('select public.admin_monitor() r'), /permission denied/);
  console.log('Painel financeiro: cobrança, renovação, reembolso, falha, saída, compra de teste, aviso repetido, conta apagada e papéis OK.');
} finally {
  await db.close();
}
