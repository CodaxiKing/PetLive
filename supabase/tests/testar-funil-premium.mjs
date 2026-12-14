// Funil do Premium no painel admin: só a equipe (com 2FA) vê, cada etapa conta
// tutores diferentes, as origens ficam agrupadas e evento sem origem é "perfil".
// Rode com: node supabase/tests/testar-funil-premium.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const id = (n) => `49000000-0000-4000-8000-00000000000${n}`;
const membro = id(1), ana = id(2), bia = id(3), caio = id(4);
const um = (sql, args = []) => db.query(sql, args).then((r) => r.rows[0]?.r);
const funil = (dias = 30) => um('select public.admin_funil_premium($1) as r', [dias]);
// Dono do banco: prepara os dados sem passar pelas permissões do app.
const admin = () => db.exec('reset role');
// Entra como membro da equipe com o papel e o nível de 2FA pedidos.
async function equipe(papel, aal = 'aal2') {
  await admin();
  await db.query('delete from public.admin_members');
  if (papel) await db.query('insert into public.admin_members(user_id, papel) values ($1, $2)', [membro, papel]);
  await db.query("select set_config('request.jwt.claim.aal', $1, false)", [aal]);
  await entrar(db, membro);
}
const evento = (user, nome, props, quando = "now() - interval '1 hour'") =>
  db.query(`insert into public.eventos_uso(user_id, evento, props, ocorreu_em) values ($1, $2, $3::jsonb, ${quando})`, [user, nome, JSON.stringify(props)]);
try {
  // O banco em memória não tem o 2FA do Supabase: o nível vem de uma configuração da sessão.
  await db.exec(`create or replace function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('aal', current_setting('request.jwt.claim.aal', true))$$;
    insert into auth.users(id, raw_user_meta_data) values ('${membro}', '{"name":"Equipe"}'), ('${ana}', '{"name":"Ana"}'), ('${bia}', '{"name":"Bia"}'), ('${caio}', '{"name":"Caio"}');`);

  // Origem "pet": Ana bate três vezes no bloqueio e vai até o fim; Bia para no paywall.
  for (let i = 0; i < 3; i++) await evento(ana, 'premium_bloqueio', { origem: 'pet' });
  await evento(ana, 'paywall_visto', { origem: 'pet' });
  await evento(ana, 'paywall_visto', { origem: 'pet' });
  await evento(ana, 'premium_compra_iniciada', { origem: 'pet', teste: true });
  await evento(ana, 'premium_compra_iniciada', { origem: 'pet', teste: true });
  await evento(ana, 'premium_compra_concluida', { origem: 'pet', teste: true, confirmada: true });
  await evento(bia, 'premium_bloqueio', { origem: 'pet' });
  await evento(bia, 'paywall_visto', { origem: 'pet' });
  // Origem "despesas": só a Ana, que também está em "pet".
  await evento(ana, 'premium_bloqueio', { origem: 'despesas' });
  await evento(ana, 'paywall_visto', { origem: 'despesas' });
  // Sem origem (nula, ausente ou vazia) e "perfil" explícito caem juntos em "perfil".
  await evento(bia, 'paywall_visto', {});
  await evento(caio, 'paywall_visto', { origem: null });
  await evento(caio, 'paywall_visto', { origem: ' ' });
  await evento(ana, 'paywall_visto', { origem: 'perfil' });
  await evento(caio, 'premium_compra_iniciada', {});
  // Compra que a loja ainda não confirmou não conta como concluída.
  await evento(caio, 'premium_compra_concluida', { teste: false, confirmada: false });
  // Origem que o painel ainda não conhece entra do mesmo jeito.
  await evento(caio, 'premium_bloqueio', { origem: 'novidade' });
  // Fora do período de 30 dias e evento que não é do funil.
  await evento(caio, 'paywall_visto', { origem: 'pet' }, "now() - interval '40 days'");
  await evento(caio, 'app_aberto', { origem: 'pet' });

  // Quem não é da equipe, quem está sem 2FA e quem tem outro papel não entram.
  await entrar(db, ana);
  await assert.rejects(funil(), /só para a equipe/);
  await equipe('financeiro', 'aal1');
  await assert.rejects(funil(), /duas etapas/);
  await equipe('suporte');
  await assert.rejects(funil(), /função não permite/);
  await entrar(db, null, 'anon');
  await assert.rejects(funil(), /permission denied/);
  // O tutor continua sem ler os eventos direto.
  await entrar(db, ana);
  await assert.rejects(db.query('select * from public.eventos_uso'), /permission denied/);

  for (const papel of ['super', 'financeiro', 'marketing', 'leitura']) {
    await equipe(papel);
    assert.equal((await funil()).dias, 30, `${papel} vê o funil`);
  }

  const r = await funil(30);
  const linha = (origem) => r.origens.find((o) => o.origem === origem);
  assert.deepEqual(r.origens.map((o) => o.origem), ['perfil', 'pet', 'despesas', 'novidade'], 'ordem: mais gente no paywall primeiro');
  assert.deepEqual(linha('pet'), { origem: 'pet', bloqueios: 2, paywall_visto: 2, compra_iniciada: 1, compra_concluida: 1 }, 'toques repetidos contam um tutor');
  assert.deepEqual(linha('despesas'), { origem: 'despesas', bloqueios: 1, paywall_visto: 1, compra_iniciada: 0, compra_concluida: 0 });
  assert.deepEqual(linha('perfil'), { origem: 'perfil', bloqueios: 0, paywall_visto: 3, compra_iniciada: 1, compra_concluida: 0 }, 'sem origem vira perfil');
  assert.deepEqual(linha('novidade'), { origem: 'novidade', bloqueios: 1, paywall_visto: 0, compra_iniciada: 0, compra_concluida: 0 });
  // O total conta cada tutor uma vez, mesmo em mais de uma origem.
  assert.deepEqual(r.total, { bloqueios: 3, paywall_visto: 3, compra_iniciada: 2, compra_concluida: 1 });

  // Período: 90 dias alcança o paywall antigo do Caio em "pet".
  const r90 = await funil(90);
  assert.equal(r90.origens.find((o) => o.origem === 'pet').paywall_visto, 3);
  assert.equal(r90.total.paywall_visto, 3);
  for (const dias of [0, -7, 366, null]) await assert.rejects(funil(dias), /Período inválido/);

  // Sem eventos: lista vazia e total zerado.
  await admin();
  await db.query('delete from public.eventos_uso');
  await equipe('leitura');
  assert.deepEqual(await funil(7), { dias: 7, origens: [], total: { bloqueios: 0, paywall_visto: 0, compra_iniciada: 0, compra_concluida: 0 } });

  console.log('OK funil do Premium');
} finally {
  await db.close();
}
