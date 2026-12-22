// PetLive: previsão do tempo para o pet e os alertas de calor, chuva e frio.
//
// Com a sessão do tutor, devolve o resumo da região dele. Com a chave de
// serviço (pg_cron, duas vezes por hora), atualiza as previsões e avisa.
//
// Fonte: MET Norway, Locationforecast 2.0 (CC BY 4.0, uso comercial livre).
// Os termos pedem: identificar o app, guardar a resposta até o "Expires",
// If-Modified-Since e menos de 20 consultas por segundo.
// Segredo: CLIMA_CONTATO, site ou e-mail da empresa para o serviço nos achar.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { chamadaDeServico, chaveServico } from '../_shared/chaves.ts';
import { converterMet, decidirAvisos, juntar, resumir, type Contexto, type Hora } from '../_shared/clima.ts';

type Ponto = { celula: string; lat: number; lng: number };
type Previsao = { celula: string; horas: Hora[]; modificado: string | null; buscado_em: string; expira_em: string };

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
const VALIDADE_MAXIMA = 6 * 3600_000;

async function ler(db: SupabaseClient, celulas: string[]): Promise<Map<string, Previsao>> {
  const mapa = new Map<string, Previsao>();
  for (let i = 0; i < celulas.length; i += 100) {
    const { data, error } = await db.from('clima_previsao').select('celula, horas, modificado, buscado_em, expira_em').in('celula', celulas.slice(i, i + 100));
    if (error) throw new Error(error.message);
    for (const p of (data ?? []) as Previsao[]) mapa.set(p.celula, p);
  }
  return mapa;
}

async function buscar(db: SupabaseClient, ponto: Ponto, antiga: Previsao | undefined, contato: string): Promise<Previsao> {
  const r = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${ponto.lat}&lon=${ponto.lng}`, {
    headers: { 'User-Agent': `PetLive/1.0 ${contato}`, ...(antiga?.modificado ? { 'If-Modified-Since': antiga.modificado } : {}) },
    signal: AbortSignal.timeout(10_000),
  });
  if (r.status === 203) console.warn('clima: versão da API em fim de vida');
  if (r.status !== 304 && !r.ok) throw new Error(`Serviço de clima respondeu ${r.status}`);
  const novas = r.status === 304 ? null : converterMet(await r.json());
  const expira = Date.parse(r.headers.get('Expires') ?? '');
  const nova: Previsao = {
    celula: ponto.celula,
    horas: novas ? juntar(antiga?.horas ?? [], novas) : antiga!.horas,
    modificado: r.headers.get('Last-Modified') ?? antiga?.modificado ?? null,
    buscado_em: new Date().toISOString(),
    expira_em: new Date(Number.isFinite(expira) ? expira : Date.now() + 1800_000).toISOString(),
  };
  const { error } = await db.from('clima_previsao').upsert({ ...nova, lat: ponto.lat, lng: ponto.lng });
  if (error) throw new Error(error.message);
  return nova;
}

async function rodada(db: SupabaseClient, contato: string) {
  const fim = Date.now() + 80_000;
  const { data, error } = await db.rpc('clima_pendentes');
  if (error) throw new Error(error.message);
  const pontos = (data ?? []) as Ponto[];
  const antigas = await ler(db, pontos.map((p) => p.celula));
  let falhas = 0, atualizadas = 0;
  // Uma por vez, com pausa: bem abaixo do limite do serviço.
  for (const p of pontos) {
    if (Date.now() > fim || falhas >= 5) break;
    try {
      await buscar(db, p, antigas.get(p.celula), contato);
      atualizadas++;
    } catch (e) {
      falhas++;
      console.error('clima:', e instanceof Error ? e.message : 'falha');
    }
    await pausa(80);
  }

  let avisos = 0;
  let depois: string | null = null;
  for (;;) {
    const { data: pagina, error: erro } = await db.rpc('clima_para_avisar', { p_depois: depois });
    if (erro) throw new Error(erro.message);
    const { ultimo, itens } = pagina as { ultimo: string | null; itens: Contexto[] };
    const previsoes = await ler(db, [...new Set(itens.map((c) => c.celula))]);
    for (const c of itens) {
      const p = previsoes.get(c.celula);
      if (!p || Date.now() - Date.parse(p.buscado_em) > VALIDADE_MAXIMA) continue;
      for (const a of decidirAvisos(c, p.horas)) {
        const { data: enviou, error: falha } = await db.rpc('clima_avisar', { p_tutor: c.tutor_id, p_tipo: a.tipo, p_titulo: a.titulo, p_corpo: a.corpo });
        if (falha) console.error('clima: aviso não enviado');
        else if (enviou) avisos++;
      }
    }
    if (!ultimo) break;
    depois = ultimo;
  }
  return { atualizadas, falhas, avisos };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ erro: 'metodo', mensagem: 'Use POST.' }, 405);
  const contato = (Deno.env.get('CLIMA_CONTATO') ?? '').trim();
  if (!contato) return json({ erro: 'configuracao', mensagem: 'A previsão do tempo ainda não está disponível.' }, 503);
  const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', chaveServico(), { auth: { persistSession: false } });
  try {
    if (chamadaDeServico(req)) return json(await rodada(db, contato));

    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: quem } = token ? await db.auth.getUser(token) : { data: { user: null } };
    if (!quem.user) return json({ erro: 'sem_sessao', mensagem: 'Entre na sua conta.' }, 401);
    const { data, error } = await db.rpc('clima_contexto', { p_tutor: quem.user.id });
    if (error) throw new Error(error.message);
    const ctx = data as Contexto | null;
    if (!ctx) return json({ regiao: null, resumo: null });

    let previsao = (await ler(db, [ctx.celula])).get(ctx.celula);
    if (!previsao || Date.parse(previsao.expira_em) <= Date.now()) {
      // Trava geral: pontos novos demais num minuto passariam do limite do serviço.
      const { count } = await db.from('clima_previsao').select('celula', { count: 'exact', head: true }).gte('buscado_em', new Date(Date.now() - 60_000).toISOString());
      if (!previsao && (count ?? 0) > 600) throw new Error('muitas consultas no último minuto');
      try {
        previsao = await buscar(db, ctx, previsao, contato);
      } catch (e) {
        // Com o serviço fora, a previsão recente ainda serve.
        if (!previsao || Date.now() - Date.parse(previsao.buscado_em) > VALIDADE_MAXIMA) throw e;
      }
    }
    const resumo = resumir(previsao.horas, ctx.fuso, ctx.pets);
    if (!resumo) throw new Error('previsão sem a hora atual');
    return json({ regiao: { nome: ctx.nome, origem: ctx.origem }, resumo, atualizado_em: previsao.buscado_em });
  } catch (e) {
    console.error('clima:', e instanceof Error ? e.message : 'falha');
    return json({ erro: 'indisponivel', mensagem: 'Não deu para consultar o tempo agora. Tente de novo em alguns minutos.' }, 502);
  }
});
