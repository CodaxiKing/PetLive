// PetLive: executa as exclusões de conta vencidas (LGPD, BUSINESS.md 12).
// Chamada a cada 5 minutos pelo pg_cron (lgpd_worker_disparar).
//
// Para cada pedido vencido: apaga os arquivos do tutor no Storage (o SQL não
// pode apagar storage.objects) e depois o usuário do Auth, que leva junto
// profiles e todos os dados em cascata. Se algo falhar, o pedido fica
// "em_andamento" e é retomado na próxima execução.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { processarExclusao } from './processar.mjs';
import { chamadaDeServico, chaveServico } from '../_shared/chaves.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Use POST.', { status: 405 });
  const chave = chaveServico();
  // Só o cron (com a chave secreta do projeto) pode disparar.
  if (!chave || !chamadaDeServico(req)) {
    return new Response('nao autorizado', { status: 401 });
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', chave, {
    auth: { persistSession: false },
  });

  try {
    const resultado = await processarExclusao(supabase);
    return Response.json(resultado, { status: resultado.retentar ? 503 : 200 });
  } catch {
    return Response.json({ erro: 'Não foi possível processar a fila.' }, { status: 503 });
  }
});
