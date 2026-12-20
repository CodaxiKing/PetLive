// Academy: o tutor lê só os artigos publicados; artigo de condição só publica revisado.
// Rode com: node supabase/tests/testar-academy.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const tutor = '4f000000-0000-4000-8000-000000000001';
const corpo = JSON.stringify([{ tipo: 'p', texto: 'Texto do artigo.' }]);

try {
  await db.exec(`insert into auth.users(id, raw_user_meta_data) values ('${tutor}', '{"name":"Ana"}');`);
  await db.query(`insert into public.academy_artigos(id, categoria, titulo, resumo, corpo, publicado) values
    ('vacinas', 'saude', 'Vacinas em dia', 'Resumo do artigo de vacinas.', $1, true),
    ('rascunho', 'saude', 'Ainda não', 'Resumo do rascunho aqui.', $1, false)`, [corpo]);
  // Condição de saúde sem revisão não publica.
  await assert.rejects(db.query(`insert into public.academy_artigos(id, categoria, titulo, resumo, corpo, condicoes, publicado) values
    ('renal', 'condicoes', 'Renal', 'Resumo do artigo renal.', $1, '{doenca_renal}', true)`, [corpo]), /academy_condicao_revisada/);
  await assert.rejects(db.query(`insert into public.academy_artigos(id, categoria, titulo, resumo, corpo) values ('Com Espaço', 'saude', 'Título', 'Resumo do artigo.', $1)`, [corpo]), /check/);

  await entrar(db, null, 'anon');
  await assert.rejects(db.query('select id from public.academy_artigos'), /permission denied/);
  await entrar(db, tutor);
  assert.deepEqual((await db.query('select id from public.academy_artigos')).rows, [{ id: 'vacinas' }]);
  await assert.rejects(db.query(`update public.academy_artigos set titulo = 'x' where id = 'vacinas'`), /permission denied/);

  console.log('Tudo certo: Academy');
} finally {
  await db.close();
}
