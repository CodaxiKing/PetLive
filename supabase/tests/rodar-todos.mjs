// Roda todos os testar-*.mjs em paralelo, cada um num banco isolado em memória.
//   node supabase/tests/rodar-todos.mjs            todos
//   node supabase/tests/rodar-todos.mjs lgpd clima só os que têm esse nome
// Um teste novo entra sozinho. Só fica de fora quem está na lista abaixo.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pasta = dirname(fileURLToPath(import.meta.url));
const raiz = join(pasta, '../..');
const LIMITE_MS = 120_000;

const SUPABASE = 'precisa do Supabase local ligado (supabase start)';
const FORA = {
  'testar-admin.mjs': SUPABASE,
  'testar-autenticacao.mjs': SUPABASE,
  'testar-carteirinha.mjs': SUPABASE,
  'testar-cuidador.mjs': SUPABASE,
  'testar-despesas.mjs': SUPABASE,
  'testar-linha-do-tempo.mjs': SUPABASE,
  'testar-lugares.mjs': SUPABASE,
  'testar-memorial-senior.mjs': SUPABASE,
  'testar-dependencias-producao.mjs': 'usa um retrato do schema de produção (PETLIVE_SCHEMA_METADATA)',
};

const filtros = process.argv.slice(2);
const existentes = readdirSync(pasta).filter((n) => /^testar-.*\.mjs$/.test(n)).sort();
const sobrando = Object.keys(FORA).filter((n) => !existentes.includes(n));
if (sobrando.length) {
  console.error(`Tire da lista FORA, o arquivo não existe mais: ${sobrando.join(', ')}`);
  process.exit(1);
}
const fila = existentes.filter((n) => !(n in FORA) && (!filtros.length || filtros.some((f) => n.includes(f))));
const total = fila.length;
if (!total) {
  console.error('Nenhum teste encontrado.');
  process.exit(1);
}

const env = {
  ...process.env,
  PGLITE_MODULE: process.env.PGLITE_MODULE ?? join(raiz, 'node_modules/@electric-sql/pglite/dist/index.js'),
};

function rodar(nome) {
  return new Promise((pronto) => {
    const inicio = Date.now();
    let saida = '';
    const p = spawn(process.execPath, [join(pasta, nome)], { cwd: raiz, env, timeout: LIMITE_MS });
    p.stdout.on('data', (d) => (saida += d));
    p.stderr.on('data', (d) => (saida += d));
    p.on('error', (e) => (saida += e.message));
    p.on('close', (codigo, sinal) => {
      if (sinal) saida += `\nInterrompido (${sinal}) depois de ${LIMITE_MS / 1000} s.`;
      pronto({ nome, ok: codigo === 0, saida, s: ((Date.now() - inicio) / 1000).toFixed(1) });
    });
  });
}

const falhas = [];
async function trabalhador() {
  for (let nome = fila.shift(); nome; nome = fila.shift()) {
    const r = await rodar(nome);
    console.log(`${r.ok ? 'ok    ' : 'FALHOU'} ${r.nome} (${r.s} s)`);
    if (!r.ok) falhas.push(r);
  }
}
await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, trabalhador));

for (const f of falhas) console.error(`\n===== ${f.nome}\n${f.saida.split('\n').slice(-40).join('\n')}`);
if (!filtros.length) {
  console.log('\nNão rodaram aqui:');
  for (const [nome, motivo] of Object.entries(FORA)) console.log(`  ${nome}: ${motivo}`);
}
console.log(`\n${total - falhas.length} de ${total} passaram.`);
process.exit(falhas.length ? 1 : 0);
