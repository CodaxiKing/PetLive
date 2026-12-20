import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../lib/supabase';

type ModuloGoogle = typeof import('@react-native-google-signin/google-signin');

/**
 * Cliente OAuth do tipo Web (Google Cloud). É ele que faz o Google devolver o
 * idToken que o Supabase aceita. Não é segredo: vai no bundle.
 */
const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() ?? '';

let moduloGoogle: Promise<ModuloGoogle | null> | null = null;

/**
 * Carrega o login nativo do Google só quando ele existe no build. Um APK
 * antigo que recebeu esta versão por OTA não tem o módulo nativo, e o import
 * direto derrubaria o app (TurboModuleRegistry.getEnforcing).
 */
function carregarModuloGoogle(): Promise<ModuloGoogle | null> {
  if (Platform.OS !== 'android' || !WEB_CLIENT_ID) return Promise.resolve(null);
  moduloGoogle ??= import('@react-native-google-signin/google-signin')
    .then((m) => {
      m.GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
      return m;
    })
    .catch(() => null);
  return moduloGoogle;
}

/**
 * Entrar com Google (board P0 "Telas Criar conta e Entrar (e-mail e
 * Google)"). No Android abre a janela nativa de escolher conta do celular e
 * troca o idToken por sessão (signInWithIdToken). Sem o módulo nativo, sem o
 * client ID ou se o Google recusar a configuração, cai no login pelo
 * navegador, que funciona em qualquer build.
 *
 * Devolve false quando o tutor fecha a janela sem entrar.
 */
export async function entrarComGoogle(): Promise<boolean> {
  const nativo = await entrarComGoogleNativo();
  if (nativo !== 'indisponivel') return nativo;
  return entrarComGooglePeloNavegador();
}

async function entrarComGoogleNativo(): Promise<boolean | 'indisponivel'> {
  const m = await carregarModuloGoogle();
  if (!m) return 'indisponivel';

  let idToken: string | null;
  try {
    await m.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const resposta = await m.GoogleSignin.signIn();
    if (!m.isSuccessResponse(resposta)) return false;
    idToken = resposta.data.idToken;
  } catch (e) {
    if (m.isErrorWithCode(e)) {
      if (e.code === m.statusCodes.SIGN_IN_CANCELLED) return false;
      if (e.code === m.statusCodes.IN_PROGRESS) return false;
    }
    // Sem Google Play, SHA-1 não cadastrado no Google Cloud (DEVELOPER_ERROR)
    // ou outra falha do lado nativo: o navegador ainda consegue entrar.
    return 'indisponivel';
  }
  if (!idToken) return 'indisponivel';

  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
  if (error) throw error;
  return true;
}

/**
 * Esquece a conta Google escolhida no aparelho, para o próximo login mostrar
 * de novo a lista de contas. Não falha: sair do PetLive não depende disso.
 */
export async function sairDoGoogle(): Promise<void> {
  const m = await carregarModuloGoogle();
  if (!m) return;
  await m.GoogleSignin.signOut().catch(() => undefined);
}

async function entrarComGooglePeloNavegador(): Promise<boolean> {
  const redirectTo = Linking.createURL('auth/callback');

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;

  const resultado = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (resultado.type !== 'success') return false;

  await criarSessaoDoRetorno(resultado.url);
  return true;
}

/** Retorno do Supabase: `?code=` (PKCE) ou tokens no `#` (fluxo implícito). */
async function criarSessaoDoRetorno(url: string): Promise<void> {
  const { queryParams } = Linking.parse(url);
  const erro = queryParams?.error_description ?? queryParams?.error;
  if (typeof erro === 'string') throw new Error(erro);

  const code = queryParams?.code;
  if (typeof code === 'string') {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return;
  }

  const fragmento = new URLSearchParams(url.split('#')[1] ?? '');
  const access_token = fragmento.get('access_token');
  const refresh_token = fragmento.get('refresh_token');
  if (!access_token || !refresh_token) throw new Error('Login com Google não retornou a sessão.');

  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  if (error) throw error;
}
