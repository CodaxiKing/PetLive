import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Surgir } from '../../src/components/Animacoes';
import { appleDisponivel, entrarComApple } from '../../src/auth/apple';
import { entrarComGoogle } from '../../src/auth/google';
import { textoDeErro } from '../../src/lib/erros';
import { supabaseConfigurado } from '../../src/lib/supabase';
import { colors } from '../../src/theme/colors';
import { fontFamily } from '../../src/theme/typography';

const FOTO = require('../../assets/fotos/boas-vindas.jpg');
const LOGO = require('../../assets/logo-petlive.png');

/** Sem detalhe interno: só diferencia falta de internet. */
function mensagemDeErro(e: unknown): string {
  const m = textoDeErro(e).toLowerCase();
  if (m.includes('fetch') || m.includes('network')) return 'Sem conexão com o servidor. Verifique sua internet.';
  return 'Não foi possível entrar agora. Tente de novo ou use o e-mail.';
}

/** O "G" colorido do Google, para o botão seguir a marca. */
function LogoGoogle() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
      <Path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" />
      <Path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" />
      <Path fill="#FBBC05" d="M6.4 14a6 6 0 0 1 0-3.9V7.5H3.1a10 10 0 0 0 0 9z" />
      <Path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5L6.4 10C7.2 7.8 9.4 6 12 6z" />
    </Svg>
  );
}

/**
 * Entrada (redesenho, canvas "Entrar"): a foto de ponta a ponta com o logo e
 * o título por cima, e uma folha branca com o login da conta que o tutor já
 * usa no celular. No iPhone o Apple vem primeiro; no Android, o Google, que
 * abre a janela nativa de contas (src/auth/google.ts). O e-mail fica como
 * alternativa. A foto é do Pexels e mostra uma tutora, não um usuário.
 */
export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [comApple, setComApple] = useState(false);
  const [ocupado, setOcupado] = useState<'apple' | 'google' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tamanho, setTamanho] = useState({ l: 0, a: 0 });

  useEffect(() => {
    appleDisponivel().then(setComApple);
  }, []);

  async function entrar(qual: 'apple' | 'google') {
    if (ocupado) return;
    setErro(null);
    if (!supabaseConfigurado) {
      setErro('Configure o .env com as chaves do Supabase para continuar.');
      return;
    }
    setOcupado(qual);
    try {
      // Com sessão criada, o layout raiz troca a rota sozinho.
      await (qual === 'apple' ? entrarComApple() : entrarComGoogle());
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setOcupado(null);
    }
  }

  const botaoGoogle = (
    <Pressable
      key="google"
      accessibilityRole="button"
      accessibilityLabel="Continuar com Google"
      accessibilityState={{ busy: ocupado === 'google', disabled: ocupado !== null }}
      disabled={ocupado !== null}
      onPress={() => entrar('google')}
      style={({ pressed }) => [estilos.google, pressed && { opacity: 0.7 }, ocupado && { opacity: 0.6 }]}
    >
      <LogoGoogle />
      <Text style={estilos.googleTexto}>{ocupado === 'google' ? 'Abrindo o Google…' : 'Continuar com Google'}</Text>
    </Pressable>
  );
  const botaoApple = comApple ? (
    <AppleAuthentication.AppleAuthenticationButton
      key="apple"
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={28}
      onPress={() => entrar('apple')}
      style={estilos.apple}
    />
  ) : null;

  return (
    <View style={estilos.tela}>
      <View
        style={estilos.topo}
        onLayout={(e) => setTamanho({ l: e.nativeEvent.layout.width, a: e.nativeEvent.layout.height })}
      >
        <Image source={FOTO} resizeMode="cover" style={estilos.foto} accessibilityIgnoresInvertColors />
        {tamanho.l > 0 ? (
          <Svg width={tamanho.l} height={tamanho.a} style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
            <Defs>
              <LinearGradient id="sombra" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.black} stopOpacity={0.55} />
                <Stop offset="0.38" stopColor={colors.black} stopOpacity={0} />
                <Stop offset="0.55" stopColor={colors.black} stopOpacity={0} />
                <Stop offset="1" stopColor={colors.black} stopOpacity={0.8} />
              </LinearGradient>
            </Defs>
            <Rect width={tamanho.l} height={tamanho.a} fill="url(#sombra)" />
          </Svg>
        ) : null}
        <View style={[estilos.marca, { top: insets.top + 16 }]}>
          <Image source={LOGO} style={estilos.logo} accessibilityIgnoresInvertColors />
          <Text style={estilos.marcaTexto}>PetLive</Text>
        </View>
        <Text style={estilos.titulo} accessibilityRole="header">
          A saúde e a rotina do seu pet num lugar só
        </Text>
      </View>

      <Surgir style={[estilos.folha, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
        <Text style={estilos.convite}>Entre com a conta que você já usa no celular</Text>
        {Platform.OS === 'ios' ? [botaoApple, botaoGoogle] : [botaoGoogle, botaoApple]}
        {erro ? <Text style={estilos.erro}>{erro}</Text> : null}
        <View style={estilos.links}>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push('/criar-conta')}>
            <Text style={estilos.link}>Usar e-mail</Text>
          </Pressable>
          <Text style={estilos.ponto}>·</Text>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push('/criar-conta?modo=entrar')}>
            <Text style={estilos.link}>Já tenho conta</Text>
          </Pressable>
        </View>
        <Text style={estilos.termos}>
          Ao continuar, você aceita os termos de uso e a política de privacidade do PetLive.
        </Text>
      </Surgir>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.black },
  topo: { flex: 1, overflow: 'hidden' },
  foto: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: '100%', height: '100%' },
  marca: { position: 'absolute', left: 24, flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 44, height: 44, borderRadius: 12 },
  marcaTexto: { fontFamily: fontFamily.extraBold, fontSize: 24, color: colors.white },
  titulo: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: 54,
    fontFamily: fontFamily.extraBold,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.6,
    color: colors.white,
  },
  folha: {
    marginTop: -28,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 24,
    paddingTop: 26,
    gap: 12,
  },
  convite: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.textMuted, textAlign: 'center', marginBottom: 4 },
  apple: { height: 56, width: '100%' },
  google: {
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: colors.white,
  },
  googleTexto: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  erro: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.emergency, textAlign: 'center' },
  links: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingVertical: 4 },
  link: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep, paddingVertical: 4 },
  ponto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.textMuted },
  termos: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
});
