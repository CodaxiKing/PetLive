// Chaves das Edge Functions (_shared/chaves.ts): prefere as novas, aceita a legada.
// Rode com: node supabase/tests/testar-chaves-funcoes.mjs
import assert from 'node:assert/strict';
const env = {};
globalThis.Deno = { env: { get: (k) => env[k] } };
const m = await import('../functions/_shared/chaves.ts');
const req = (h) => new Request('https://x', { headers: h });
env.SUPABASE_SERVICE_ROLE_KEY = 'eyJlegado';
assert.equal(m.chaveServico(), 'eyJlegado');
env.SUPABASE_SECRET_KEYS = JSON.stringify({ outra: 'sb_secret_b', default: 'sb_secret_a' });
env.SUPABASE_PUBLISHABLE_KEYS = JSON.stringify({ default: 'sb_publishable_a' });
assert.equal(m.chaveServico(), 'sb_secret_a');
assert.equal(m.chavePublica(), 'sb_publishable_a');
assert.ok(m.chamadaDeServico(req({ apikey: 'sb_secret_a' })));
assert.ok(m.chamadaDeServico(req({ apikey: 'sb_secret_b' })));
assert.ok(m.chamadaDeServico(req({ Authorization: 'Bearer eyJlegado' })));
assert.ok(!m.chamadaDeServico(req({ apikey: 'sb_publishable_a' })));
assert.ok(!m.chamadaDeServico(req({})));
assert.ok(!m.chamadaDeServico(req({ apikey: 'sb_secret_' })));
env.SUPABASE_SECRET_KEYS = 'lixo';
assert.equal(m.chaveServico(), 'eyJlegado');
console.log('chaves ok');
