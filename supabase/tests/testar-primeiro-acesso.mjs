// Conta nova: o aceite do cadastro vale como consentimento e o app consegue
// ler e gravar os consentimentos do próprio tutor (e só dele).
// Rode com: node supabase/tests/testar-primeiro-acesso.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const novo = '4d000000-0000-4000-8000-000000000001', google = '4d000000-0000-4000-8000-000000000002', antigo = '4d000000-0000-4000-8000-000000000003';
const db = await montarBanco();
const estados = async () => Object.fromEntries((await db.query('select tipo, versao, aceito from public.meus_consentimentos()')).rows.map((r) => [r.tipo, r.aceito && r.versao]));
try {
  await db.query('insert into auth.users(id, email, raw_user_meta_data) values ($1, $2, $3)',
    [novo, 'nova@example.com', JSON.stringify({ nome: 'Ana', aceite_termos_em: '2027-02-05T10:00:00Z' })]);
  await db.query('insert into auth.users(id, email, raw_user_meta_data) values ($1, $2, $3)', [google, 'g@example.com', JSON.stringify({ name: 'Bia' })]);

  // Criou com e-mail e marcou a caixa: nada mais a aceitar.
  await entrar(db, novo);
  assert.deepEqual(await estados(), { termos_uso: '1.0', politica_privacidade: '1.0' });
  // Entrou pelo Google: o app ainda precisa perguntar.
  await entrar(db, google);
  assert.deepEqual(await estados(), {});
  await db.query("insert into public.consentimentos(tipo, aceito, versao, origem) values ('termos_uso', true, '1.0', 'app')");
  assert.deepEqual(await estados(), { termos_uso: '1.0' });

  // Cada um só vê e grava o seu, e ninguém altera nem apaga o registro.
  assert.equal((await db.query('select count(*)::int as n from public.consentimentos')).rows[0].n, 1);
  await assert.rejects(db.query("insert into public.consentimentos(tutor_id, tipo, aceito, versao) values ($1, 'termos_uso', false, '1.0')", [novo]), /row-level security/);
  await assert.rejects(db.query('update public.consentimentos set aceito = false'), /permission denied/);
  await assert.rejects(db.query('delete from public.consentimentos'), /permission denied/);
  await entrar(db, null, 'anon');
  await assert.rejects(db.query('select * from public.consentimentos'), /permission denied/);

  // Quem revogou depois continua revogado, mesmo com um aceite repetido.
  await entrar(db, novo);
  await db.query("insert into public.consentimentos(tipo, aceito, versao, registrado_em) values ('termos_uso', false, '1.0', '2027-03-01')");
  assert.equal((await estados()).termos_uso, false);
  await db.exec('reset role');

  // Contas de antes da migração recebem o aceite que já estava guardado.
  const velho = await montarBanco({ ate: '20270205000000' });
  await velho.query('insert into auth.users(id, email, raw_user_meta_data) values ($1, $2, $3)',
    [antigo, 'a@example.com', JSON.stringify({ nome: 'Caio', aceite_termos_em: '2026-11-01T10:00:00Z' })]);
  await entrar(velho, antigo);
  await assert.rejects(velho.query('select * from public.meus_consentimentos()'), /permission denied/, 'era o defeito: a consulta falhava');
  await velho.exec('reset role');
  const { readFile } = await import('node:fs/promises');
  await velho.exec(await readFile(new URL('../migrations/20270205000000_consentimentos_acesso.sql', import.meta.url), 'utf8'));
  await entrar(velho, antigo);
  const linhas = (await velho.query('select tipo, registrado_em from public.meus_consentimentos() order by tipo')).rows;
  assert.deepEqual(linhas.map((l) => [l.tipo, l.registrado_em.toISOString()]),
    [['politica_privacidade', '2026-11-01T10:00:00.000Z'], ['termos_uso', '2026-11-01T10:00:00.000Z']]);
  console.log('primeiro acesso: ok');
  process.exit(0);
} catch (e) {
  console.error(e);
  process.exit(1);
}
