import { Icone } from '../../src/components/Icone';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { HeroiOnda } from '../../src/components/HeroiOnda';
import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Image, Platform, Pressable, StyleSheet, Text, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Surgir } from '../../src/components/Animacoes';
import { appleDisponivel, entrarComApple } from '../../src/auth/apple';
import { entrarComGoogle } from '../../src/auth/google';
import { etapaCadastro } from '../../src/lib/etapasCadastro';
import { textoDeErro } from '../../src/lib/erros';
import { supabaseConfigurado } from '../../src/lib/supabase';
import { colors } from '../../src/theme/colors';
import { fontFamily } from '../../src/theme/typography';

const FOTO = require('../../assets/fotos/boas-vindas.jpg');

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
 * Entrada (redesenho, canvas "Entrar"): o topo azul da marca com o título, uma
 * foto e os botões para entrar com a conta que o tutor já usa no celular. No iPhone o Apple vem primeiro; no Android, o Google, que
 * abre a janela nativa de contas (src/auth/google.ts). O e-mail fica como
 * alternativa. A foto é do Pexels e mostra uma tutora, não um usuário.
 */
export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [comApple, setComApple] = useState(false);
  const [ocupado, setOcupado] = useState<'apple' | 'google' | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    appleDisponivel().then(setComApple);
    void etapaCadastro('boas_vindas');
  }, []);

  async function entrar(qual: 'apple' | 'google') {
    if (ocupado) return;
    setErro(null);
    if (!supabaseConfigurado) {
      setErro('Configure o .env com as chaves do Supabase para continuar.');
      return;
    }
    setOcupado(qual);
    void etapaCadastro('cadastro_iniciado');
    try {
      // Com sessão criada, o layout raiz troca a rota sozinho.
      await (qual === 'apple' ? entrarComApple() : entrarComGoogle());
      void etapaCadastro('cadastro_enviado');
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
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
      <HeroiOnda semVoltar icone="pata" subtitulo="PetLive" titulo="A saúde e a rotina do seu pet num lugar só" />
      <Surgir style={[estilos.folha, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
        <Image source={FOTO} resizeMode="cover" style={estilos.foto} accessibilityLabel="Tutora abraçada com um cachorro branco" />
        {Platform.OS === 'ios' ? [botaoApple, botaoGoogle] : [botaoGoogle, botaoApple]}
        {erro ? <Text style={estilos.erro}>{erro}</Text> : null}
        <BotaoPrimario claro titulo="Usar e-mail" icone={<Icone nome="envelope" size={20} />} onPress={() => router.push('/criar-conta')} />
        <Pressable accessibilityRole="button" onPress={() => router.push('/criar-conta?modo=entrar')} style={estilos.entrar}>
          <Text style={estilos.link}>Já tenho conta</Text>
        </Pressable>
        <Text style={estilos.termos}>
          Ao continuar, você aceita os termos de uso e a política de privacidade do PetLive.
        </Text>
      </Surgir>
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { flexGrow: 1 },
  folha: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 6, gap: 12 },
  foto: { width: '100%', flexGrow: 1, height: 260, borderRadius: 24 },
  apple: { height: 56, width: '100%' },
  google: {
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: colors.white,
  },
  googleTexto: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  erro: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.emergency, textAlign: 'center' },
  entrar: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  link: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.primaryDeep },
  termos: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
});
