// Painel: limites do plano grátis (com simulação) e Premium cortesia, do
// registro ao fim do prazo, junto com avisos da loja e permissão por papel.
// Rode com: node supabase/tests/testar-admin-limites-cortesia.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const id = (n) => `5e000000-0000-4000-8000-00000000000${n}`;
const [equipe, ana, bia, caio, davi] = [1, 2, 3, 4, 5].map(id);
const DIA = 86400000;
const um = (sql, args = []) => db.query(sql, args).then((r) => r.rows[0]?.r);
const dono = (sql, args = []) => db.exec('reset role').then(() => um(sql, args));
const plano = (u) => dono('select plano r from public.profiles where id = $1', [u]);
const avisos = (u) => dono("select coalesce(array_agg(title order by title), '{}') r from public.notification_log where user_id = $1", [u]);
async function papel(p, aal = 'aal2') {
  await db.exec(`reset role; delete from public.admin_members; select set_config('teste.aal', '${aal}', false);`);
  if (p) await db.query('insert into public.admin_members (user_id, papel) values ($1, $2)', [equipe, p]);
  await entrar(db, equipe);
}
async function loja(tutor, status, fimEmDias, valor = 1990) {
  await entrar(db, null, 'service_role');
  const agora = Date.now();
  return um('select public.assinatura_loja_evento($1,$2,$3,$4,$5,$6,$7,$8,$9) r', [tutor, 'google_play', 'GPA.' + tutor.slice(-1), status,
    new Date(agora - 40 * DIA), new Date(agora + fimEmDias * DIA), valor, new Date(), 'mensal']);
}
const conceder = (u, dias = 30, tipo = 'teste', motivo = 'Testador do Android') => um('select public.admin_cortesia_conceder($1,$2,$3,$4) r', [u, dias, tipo, motivo]);
const rotina = () => dono('select public.assinaturas_encerrar() r');
try {
  await db.exec("create or replace function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('aal', current_setting('teste.aal', true))$$;");
  for (const [u, nome] of [[equipe, 'Equipe'], [ana, 'Ana'], [bia, 'Bia'], [caio, 'Caio'], [davi, 'Davi']]) {
    await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [u, nome.toLowerCase() + '@example.test', JSON.stringify({ name: nome })]);
  }
  for (const [u, n] of [[ana, 3], [bia, 2], [caio, 1]]) {
    for (let i = 0; i < n; i++) await db.query("insert into public.pets (tutor_id, nome, especie) values ($1, $2, 'cao')", [u, 'Pet ' + i]);
  }
  // Pet em memória não conta no limite.
  await db.query("insert into public.pets (tutor_id, nome, especie, em_memoria) values ($1, 'Saudade', 'cao', true)", [bia]);

  // ---------- Limites ----------
  await papel('leitura');
  let l = await um('select public.admin_limites() r');
  assert.deepEqual([l.ativo, l.pets_gratis, l.documentos_gratis, l.versao, l.contas_gratis, l.contas_premium], [false, 2, 5, 0, 5, 0]);
  assert.deepEqual([l.pets_contas, l.pets_leitura, l.pets_no_limite, l.documentos_contas, l.afetadas, l.compra_confirmada], [1, 1, 1, 0, 2, false]);
  // Simular outro número não salva nada.
  l = await um('select public.admin_limites(1, 5) r');
  assert.deepEqual([l.simulado.pets, l.pets_gratis, l.pets_contas, l.pets_leitura, l.afetadas], [1, 2, 2, 3, 3]);
  await assert.rejects(um('select public.admin_limites(0, 5) r'), /1 a 20 pets/);
  const salvar = (...a) => um('select public.admin_limites_salvar($1,$2,$3,$4) r', a);
  await assert.rejects(salvar(true, 2, 5, 0), /função não permite/);
  await papel('financeiro');
  await assert.rejects(salvar(true, 2, 5, 0), /função não permite/);
  await papel('super', 'aal1');
  await assert.rejects(salvar(true, 2, 5, 0), /duas etapas/);
  await papel('super');
  await assert.rejects(salvar(true, 2, 101, 0), /1 a 100 documentos/);
  await salvar(true, 3, 6, 0);
  await assert.rejects(salvar(false, 3, 6, 0), /Outra pessoa mudou/);
  l = await um('select public.admin_limites() r');
  assert.deepEqual([l.ativo, l.pets_gratis, l.documentos_gratis, l.versao], [true, 3, 6, 1]);
  await entrar(db, ana);
  await assert.rejects(db.query("insert into public.pets (tutor_id, nome, especie) values ($1, 'Quarto', 'cao')", [ana]), /limite de pets/);

  // ---------- Cortesia ----------
  await papel('suporte');
  await assert.rejects(conceder(ana), /função não permite/);
  await papel('financeiro');
  await assert.rejects(conceder(ana, 0), /1 a 365 dias/);
  await assert.rejects(conceder(ana, 30, 'amigo'), /tipo da cortesia/);
  await assert.rejects(conceder(ana, 30, 'teste', '  a '), /motivo/);
  await assert.rejects(conceder(id(9)), /Conta não encontrada/);
  const c = await conceder(ana);
  assert.equal(await plano(ana), 'premium');
  assert.deepEqual(await avisos(ana), ['Você ganhou o Premium']);
  // Com o Premium o limite deixa de valer.
  await entrar(db, ana);
  await db.query("insert into public.pets (tutor_id, nome, especie) values ($1, 'Quarto', 'cao')", [ana]);
  const minha = await um('select public.minha_assinatura($1) r', [ana]);
  assert.equal(minha.assinatura, null);
  assert.equal(Date.parse(minha.cortesia_ate), Date.parse(c.fim));
  await assert.rejects(db.query('select * from public.premium_cortesias'), /permission denied/);
  await assert.rejects(conceder(ana), /só para a equipe/);

  await papel('financeiro');
  await assert.rejects(conceder(ana), /já tem uma cortesia/);
  const p = await um('select public.admin_cortesia_prorrogar($1, 10) r', [c.id]);
  assert.equal(Math.round((Date.parse(p.fim) - Date.parse(c.fim)) / DIA), 10);
  await assert.rejects(um('select public.admin_cortesia_prorrogar($1, 365) r', [c.id]), /até 1 ano/);

  // Aviso da loja no meio da cortesia: assinou, venceu, e o Premium continua sem avisar que acabou.
  await loja(ana, 'ativa', 20);
  await loja(ana, 'expirada', -1);
  assert.equal(await plano(ana), 'premium');
  assert.deepEqual(await avisos(ana), ['Você ganhou o Premium']);
  // Contas: cortesia não é pagante.
  await papel('financeiro');
  const contas = await um("select public.admin_contas(null, 'cortesia', 100) r");
  assert.deepEqual([contas.resumo.pagantes, contas.resumo.cortesia, contas.contas.map((x) => x.nome)], [0, 1, ['Ana']]);
  assert.ok(contas.contas[0].cortesia_ate);

  // O prazo acabou: a rotina fecha, avisa e volta ao grátis. De novo não faz nada.
  await dono("update public.premium_cortesias set inicio = now() - interval '40 days', fim = now() - interval '1 minute' where tutor_id = $1 returning null r", [ana]);
  assert.equal(await rotina(), 1);
  assert.equal(await rotina(), 0);
  assert.equal(await plano(ana), 'gratis');
  assert.deepEqual(await avisos(ana), ['Seu Premium de presente terminou', 'Você ganhou o Premium']);

  // Bia ganhou e depois assinou: o fim da cortesia não derruba nem avisa.
  await papel('financeiro');
  await conceder(bia, 5, 'compensacao', 'Falha no backup');
  await loja(bia, 'ativa', 25);
  await dono("update public.premium_cortesias set inicio = now() - interval '9 days', fim = now() - interval '1 minute' where tutor_id = $1 returning null r", [bia]);
  await rotina();
  assert.equal(await plano(bia), 'premium');
  assert.deepEqual(await avisos(bia), ['Você ganhou o Premium']);
  await papel('financeiro');
  await assert.rejects(conceder(bia), /já tem uma assinatura/);

  // Caio: vencida e ainda aberta não impede uma nova; encerrar antes volta ao grátis na hora.
  await conceder(caio, 3);
  await dono("update public.premium_cortesias set inicio = now() - interval '9 days', fim = now() - interval '1 minute' where tutor_id = $1 returning null r", [caio]);
  await papel('financeiro');
  const nova = await conceder(caio, 7, 'parceiro', 'Clínica parceira');
  await um('select public.admin_cortesia_encerrar($1) r', [nova.id]);
  assert.equal(await plano(caio), 'gratis');
  await papel('financeiro');
  await assert.rejects(um('select public.admin_cortesia_encerrar($1) r', [nova.id]), /já terminou/);
  await assert.rejects(um('select public.admin_cortesia_prorrogar($1, 5) r', [nova.id]), /já terminou/);

  // Lista: Davi tem Premium ligado direto no banco, sem prazo.
  await dono("update public.profiles set plano = 'premium' where id = $1 returning null r", [davi]);
  await papel('suporte');
  const lista = await um('select public.admin_cortesias() r');
  assert.deepEqual(lista.resumo, { ativas: 0, terminaram: 4, acabam_7d: 0, assinaram: 2, pessoas: 3 });
  assert.equal(lista.sem_prazo, 1);
  assert.equal(lista.itens.find((x) => x.motivo === 'Clínica parceira').encerrada_antes, true);
  assert.equal(lista.itens[0].por, 'Equipe');
  assert.equal((await um("select public.admin_cortesias('ativa') r")).total, 0);

  const acoes = await dono("select array_agg(distinct acao order by acao) r from public.audit_log");
  assert.deepEqual(acoes, ['deu Premium cortesia', 'encerrou a cortesia', 'ligou os limites do plano grátis', 'prorrogou a cortesia']);
  for (const f of ['cortesia_ate(uuid)', 'premium_sincronizar(uuid)', 'admin_cortesias(text,int)', 'admin_limites(int,int)']) {
    assert.equal(await dono(`select has_function_privilege('anon', 'public.${f}', 'execute') r`), false, f);
  }
  assert.equal(await dono("select has_function_privilege('authenticated', 'public.premium_sincronizar(uuid)', 'execute') r"), false);
  // Apagar a conta leva as cortesias junto.
  await dono('delete from auth.users where id = $1 returning null r', [caio]);
  assert.equal(await dono('select count(*)::int r from public.premium_cortesias where tutor_id = $1', [caio]), 0);
  console.log('OK: limites simulados e salvos só pelo super; cortesia dada, prorrogada, encerrada e vencida, sem conflito com a loja e fora dos pagantes.');
} finally {
  await db.close();
}
