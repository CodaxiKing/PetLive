import { textoDeErro } from '../lib/erros';
import { supabase } from '../lib/supabase';
import { enviarDose } from '../remedios/doses';
import { enviarDiario } from '../saude/diario';
import { gravarPeso } from '../saude/peso';
import { donoDaFila, itensDaFila, mudarItem, recusaDefinitiva, semRedeNoErro, type ItemFila } from './fila';

async function enviarItem(dono: string, item: ItemFila): Promise<void> {
  if (item.tipo === 'peso') return gravarPeso(item.dados.petId, item.dados.kg, item.dados.dia);
  if (item.tipo === 'dose') return enviarDose(item.dados);
  return enviarDiario(dono, item.dados, (dados) => mudarItem(dono, item.id, (i) => ({ ...i, dados }) as ItemFila));
}

let emCurso: Promise<number> | null = null;

/**
 * Envia o que esperava pela internet, na ordem em que foi registrado.
 * Devolve quantos foram. Sem rede ou com o servidor fora do ar, para e
 * espera a próxima vez; o que o servidor recusa fica marcado para o tutor.
 */
export function enviarPendentes(): Promise<number> {
  emCurso ??= enviar().finally(() => {
    emCurso = null;
  });
  return emCurso;
}

async function enviar(): Promise<number> {
  const dono = await donoDaFila();
  const itens = (await itensDaFila()).filter((i) => !i.erro);
  if (!dono || itens.length === 0) return 0;
  let enviados = 0;
  for (const item of itens) {
    // Renova a sessão se preciso; nunca envia pela conta de outra pessoa.
    const { data } = await supabase.auth.getSession();
    if (data.session?.user.id !== dono) return enviados;
    try {
      await enviarItem(dono, item);
      await mudarItem(dono, item.id, () => null);
      enviados++;
    } catch (e) {
      if (semRedeNoErro(e)) return enviados;
      // Servidor fora do ar ou sessão por renovar: este espera, os outros tentam.
      if (!recusaDefinitiva(e)) continue;
      await mudarItem(dono, item.id, (i) => ({ ...i, erro: textoDeErro(e) }));
    }
  }
  return enviados;
}
