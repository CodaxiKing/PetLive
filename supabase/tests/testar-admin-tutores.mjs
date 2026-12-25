// Painel: Usuários e pets em cards (filtros, ordem, páginas, pendências) e a
// ficha do tutor, sem dados de saúde e com valores só para quem pode ver.
// Rode com: node supabase/tests/testar-admin-tutores.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const id = (n) => `5f000000-0000-4000-8000-00000000000${n}`;
const [equipe, ana, bia, caio] = [1, 2, 3, 4].map(id);
const um = (sql, args = []) => db.query(sql, args).then((r) => r.rows[0]?.r);
const papel = async (p) => {
  await db.exec('reset role; delete from public.admin_members');
  if (p) await db.query('insert into public.admin_members (user_id, papel) values ($1, $2)', [equipe, p]);
  await entrar(db, equipe);
};
const tutores = (filtro = 'todos', { busca = null, ordem = 'nome', pagina = 0, por = 24 } = {}) =>
  um('select public.admin_tutores($1,$2,$3,$4,$5) r', [busca, filtro, ordem, pagina, por]);
const nomes = (r) => r.itens.map((i) => i.nome);
try {
  await db.exec(`create or replace function auth.jwt() returns jsonb language sql stable as $$select '{"aal":"aal2"}'::jsonb$$;`);
  for (const [i, u, nome] of [[1, equipe, 'Equipe'], [2, ana, 'Ana'], [3, bia, 'Bia'], [4, caio, 'Caio']]) {
    await db.query("insert into auth.users (id, email, raw_user_meta_data, created_at) values ($1, $2, $3, now() - $4 * interval '40 days')", [u, `t${i}@exemplo.test`, JSON.stringify({ name: nome }), i]);
  }
  // Ana: 7 pets (um em memória, um perdido), usou ontem. Bia: 1 pet, login antigo. Caio: sem pet, suspenso.
  for (let k = 0; k < 7; k++) {
    await db.query("insert into public.pets (tutor_id, nome, especie, foto_url, em_memoria, criado_em) values ($1, $2, 'gato', $3, $4, now() - $5 * interval '1 day')", [ana, 'Pet' + k, k ? null : 'https://x/p.jpg', k === 0, 20 - k]);
  }
  await db.query("insert into public.pets (tutor_id, nome, especie) values ($1, 'Rex', 'cao')", [bia]);
  await db.query("insert into public.lost_alerts (pet_id, tutor_id, lat, lng, visto_em) select id, tutor_id, 0, 0, now() from public.pets where nome = 'Pet3'", []);
  await db.query("insert into public.eventos_uso (user_id, evento, ocorreu_em) values ($1, 'app_aberto', now() - interval '1 day'), ($1, 'app_aberto', now() - interval '25 hours'), ($1, 'app_aberto', now() - interval '5 days')", [ana]);
  await db.query("update auth.users set last_sign_in_at = now() - interval '60 days' where id = $1", [bia]);
  await db.query("update auth.users set banned_until = now() + interval '1 year' where id = $1", [caio]);
  await db.query("insert into public.lgpd_requests (user_id, tipo) values ($1, 'exportar')", [bia]);
  await db.query("update public.profiles set plano = 'premium', cidade = 'Recife' where id = $1", [bia]);
  await db.query("insert into public.receitas (origem, valor_centavos, tutor_id) values ('premium', 1990, $1), ('premium', -1990, $1), ('premium', 1990, $1)", [bia]);
  await db.query("insert into public.vaccinations (pet_id, nome, aplicada_em) select id, 'V10', current_date from public.pets where nome = 'Rex'");

  // ---------- Permissão ----------
  for (const p of [null, 'financeiro', 'marketing']) {
    await papel(p);
    await assert.rejects(tutores(), /só para a equipe|função não permite/);
    await assert.rejects(um('select public.admin_usuario($1) r', [ana]), /só para a equipe|função não permite/);
  }
  await entrar(db, null, 'anon');
  await assert.rejects(tutores(), /permission denied/);

  // ---------- Lista ----------
  await papel('suporte');
  const r = await tutores();
  assert.deepEqual(nomes(r), ['Ana', 'Bia', 'Caio', 'Equipe']);
  assert.deepEqual(r.resumo, { todos: 4, ativos: 1, inativos: 2, suspensos: 1, premium: 1, gratis: 3, sem_pet: 2, pendencia: 2, novos_30d: 0, pets: 8 });
  const a = r.itens[0];
  assert.equal(a.n_pets, 7);
  // Só 5 fotos no card; quem está em memória vai para o fim.
  assert.deepEqual(a.pets.map((p) => p.nome), ['Pet1', 'Pet2', 'Pet3', 'Pet4', 'Pet5']);
  assert.deepEqual([a.pendencias, r.itens[1].pendencias, r.itens[2].pendencias], [['pet_perdido'], ['lgpd'], []]);
  assert.deepEqual([a.situacao, r.itens[1].situacao, r.itens[2].situacao, r.itens[3].equipe], ['ativa', 'inativa', 'suspensa', true]);
  for (const [f, esperado] of Object.entries({ ativos: ['Ana'], inativos: ['Bia', 'Equipe'], suspensos: ['Caio'], premium: ['Bia'], gratis: ['Ana', 'Caio', 'Equipe'], sem_pet: ['Caio', 'Equipe'], pendencia: ['Ana', 'Bia'] })) {
    const x = await tutores(f);
    assert.deepEqual(nomes(x), esperado, f);
    assert.equal(x.total, esperado.length);
    assert.equal(x.resumo[f], esperado.length, 'o número do filtro bate com a lista');
  }
  await assert.rejects(tutores('outro'), /Filtro inválido/);
  await assert.rejects(tutores('todos', { ordem: 'x' }), /Ordem inválida/);
  assert.deepEqual(nomes(await tutores('todos', { ordem: 'recentes' })), ['Equipe', 'Ana', 'Bia', 'Caio']);
  assert.deepEqual(nomes(await tutores('todos', { ordem: 'pets' })), ['Ana', 'Bia', 'Equipe', 'Caio']);
  assert.deepEqual(nomes(await tutores('todos', { ordem: 'uso' })).slice(0, 2), ['Ana', 'Bia']);
  assert.deepEqual(nomes(await tutores('todos', { pagina: 1, por: 3 })), ['Equipe']);
  for (const busca of ['rex', 'recife', 't3@']) assert.deepEqual(nomes(await tutores('todos', { busca })), ['Bia'], busca);

  // ---------- Ficha ----------
  let f = await um('select public.admin_usuario($1) r', [ana]);
  assert.equal(f.pets.length, 7);
  assert.deepEqual(f.pets.filter((p) => p.perdido).map((p) => p.nome), ['Pet3']);
  assert.ok(f.dias_uso_30d >= 2 && f.dias_uso_30d <= 3);
  for (const chave of ['peso', 'castrado', 'alergias', 'observacoes', 'microchip']) assert.ok(!(chave in f.pets[0]), chave);
  f = await um('select public.admin_usuario($1) r', [bia]);
  assert.deepEqual([f.vacinas, f.cidade, f.pago_centavos, f.pedidos_lgpd.length], [1, 'Recife', null, 1]);
  assert.equal(await um('select public.admin_usuario($1) r', [id(9)]), null);
  await papel('leitura');
  assert.equal((await um('select public.admin_usuario($1) r', [bia])).pago_centavos, 1990);
  await papel('moderacao');
  await um('select public.admin_suspender($1, true, $2) r', [bia, 'Spam']);
  f = await um('select public.admin_usuario($1) r', [bia]);
  assert.deepEqual([f.suspenso, f.historico[0].acao, f.historico[0].motivo, f.historico[0].por], [true, 'suspendeu a conta', 'Spam', 'Equipe']);
  console.log('OK: tutores em cards com filtros, ordem, páginas e pendências; ficha completa, sem saúde por pet e com valores só para quem pode.');
} finally {
  await db.close();
}
