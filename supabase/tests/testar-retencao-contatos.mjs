// Mensagens do site: o job diário apaga as que completam 12 meses e só elas.
// Rode com: node supabase/tests/testar-retencao-contatos.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const jobs = async () => (await db.query("select schedule, command from cron.job where jobname = 'petlive-contatos-site-retencao'")).rows;

// Aplicar de novo não duplica o agendamento.
await db.exec(await readFile(new URL('../migrations/20270212000000_retencao_contatos_site.sql', import.meta.url), 'utf8'));
const [job, ...outros] = await jobs();
assert.ok(job, 'job agendado');
assert.equal(outros.length, 0);
assert.equal(job.schedule, '55 6 * * *');

await db.exec(`insert into public.site_contacts (tipo, nome, email, mensagem, criado_em) values
  ('contato', 'Antiga', 'a@exemplo.com', 'mensagem', now() - interval '13 months'),
  ('lojista', 'No limite', 'b@exemplo.com', null, now() - interval '12 months'),
  ('contato', 'Onze meses', 'c@exemplo.com', 'mensagem', now() - interval '11 months'),
  ('contato', 'Nova', 'd@exemplo.com', 'mensagem', now());`);
// As notas do chamado não podem impedir a limpeza, e saem junto.
const { rows: [ref] } = await db.query(`select conrelid::regclass::text as tabela from pg_constraint
  where contype = 'f' and confrelid = 'public.site_contacts'::regclass and confdeltype <> 'c'`);
assert.equal(ref, undefined, 'toda referência a site_contacts apaga em cascata');

await db.exec(job.command);
const { rows } = await db.query('select nome from public.site_contacts order by criado_em');
assert.deepEqual(rows.map((r) => r.nome), ['Onze meses', 'Nova']);
console.log('retenção dos contatos do site ok');
await db.close();
