import { criarClienteTemporario, supabase } from '../lib/supabase';
import { comPermissoes, conferirLimites, type LimitesPlano } from './limites';
import type { PermissaoGuarda } from '../guarda/permissoes';

/**
 * O que a conta pode fazer nos pets que dividem com ela. Se esta parte falha,
 * as telas ficam como as de quem registra e o banco recusa a gravação.
 */
async function carregarPermissoes(cliente: ReturnType<typeof criarClienteTemporario>, conta: string) {
  try {
    const { data } = await cliente.from('pet_members').select('pet_id, permissao').eq('user_id', conta);
    return (data ?? []) as { pet_id: string; permissao: PermissaoGuarda }[];
  } catch {
    return [];
  }
}

export async function consultarLimites(tutor: string): Promise<LimitesPlano> {
  const { data, error } = await supabase.auth.getSession();
  if (error || data.session?.user.id !== tutor) throw new Error('A conta mudou. Entre novamente.');
  const cliente = criarClienteTemporario(data.session.access_token);
  const [resultado, vinculos] = await Promise.all([
    cliente.rpc('limites_meu_plano', { p_tutor: tutor }),
    carregarPermissoes(cliente, tutor),
  ]);
  if (resultado.error) throw new Error('Não foi possível atualizar os limites.');
  const atual = await supabase.auth.getSession();
  if (atual.error || atual.data.session?.user.id !== tutor) throw new Error('A conta mudou. Entre novamente.');
  return comPermissoes(conferirLimites(resultado.data), vinculos);
}
