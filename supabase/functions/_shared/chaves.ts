// Chaves do projeto dentro das Edge Functions.
//
// O Supabase injeta as chaves novas em SUPABASE_SECRET_KEYS e
// SUPABASE_PUBLISHABLE_KEYS (JSON por nome, com "default"). As antigas
// (SUPABASE_SERVICE_ROLE_KEY e SUPABASE_ANON_KEY, JWTs) ficam só como
// reserva: param de funcionar quando as chaves legadas forem desativadas
// no painel (Settings > API Keys).
//
// Sem imports: funciona no Deno e no tsc do app.

function daLista(nome: string): string[] {
  try {
    const lista = JSON.parse(Deno.env.get(nome) ?? '');
    if (!lista || typeof lista !== 'object') return [];
    const valores = Object.entries(lista as Record<string, unknown>)
      .sort(([a], [b]) => (a === 'default' ? -1 : b === 'default' ? 1 : 0))
      .map(([, v]) => v)
      .filter((v): v is string => typeof v === 'string' && v.length > 0);
    return valores;
  } catch {
    return [];
  }
}

/** Chave de serviço (ignora RLS). Só no servidor. */
export function chaveServico(): string {
  return daLista('SUPABASE_SECRET_KEYS')[0] ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

/** Chave pública, para clientes que agem com a sessão de quem chamou. */
export function chavePublica(): string {
  return daLista('SUPABASE_PUBLISHABLE_KEYS')[0] ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '';
}

function iguais(a: string, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

/**
 * A chamada veio de um serviço do próprio projeto (cron via pg_net)?
 * Aceita a chave secreta nova no cabeçalho apikey (o recomendado) ou em
 * Authorization: Bearer, e a service_role legada enquanto ela existir.
 */
export function chamadaDeServico(req: Request): boolean {
  const aceitas = [...daLista('SUPABASE_SECRET_KEYS'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''].filter(Boolean);
  const enviadas = [
    req.headers.get('apikey') ?? '',
    (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''),
  ].filter(Boolean);
  return enviadas.some((enviada) => aceitas.some((aceita) => iguais(enviada, aceita)));
}
