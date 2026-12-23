import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';

/** Mesma chave que o supabase-js usa para guardar a sessão neste aparelho. */
function chaveDaSessao(): string | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!url) return null;
  try {
    return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
  } catch {
    return null;
  }
}

/**
 * A sessão guardada no aparelho, mesmo vencida. O `getSession()` devolve
 * nulo quando a sessão venceu e não há internet para renovar; quem usa isto
 * só precisa saber de quem é a conta (a cópia de leitura e a fila de envio).
 * Ao sair da conta o supabase-js apaga a sessão, e aqui volta nulo.
 */
export async function sessaoGuardada(): Promise<Session | null> {
  const chave = chaveDaSessao();
  if (!chave) return null;
  try {
    const sessao = JSON.parse((await AsyncStorage.getItem(chave)) ?? 'null') as Session | null;
    return typeof sessao?.user?.id === 'string' && sessao.refresh_token ? sessao : null;
  } catch {
    return null;
  }
}
