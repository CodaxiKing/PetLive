import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type TextInputInstance,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { Campo } from '../../src/components/Campo';
import { ControleSegmentado } from '../../src/components/ControleSegmentado';
import * as AppleAuthentication from 'expo-apple-authentication';
import { appleDisponivel, entrarComApple } from '../../src/auth/apple';
import { entrarComGoogle } from '../../src/auth/google';
import { MINIMO_SENHA, REGRA_SENHA, faltaNaSenhaNova } from '../../src/auth/regraSenha';
import { pedirNovaSenha } from '../../src/auth/senha';
import { etapaCadastro } from '../../src/lib/etapasCadastro';
import { supabase, supabaseConfigurado } from '../../src/lib/supabase';
import { SECOES_TERMOS, VERSAO_TERMOS_TEXTO } from '../../src/privacidade/textos';
import { colors } from '../../src/theme/colors';
import { spacing } from '../../src/theme/tokens';
import { fontFamily, typography } from '../../src/theme/typography';
import { HeroiOnda } from '../../src/components/HeroiOnda';
import { textoDeErro } from '../../src/lib/erros';

type Modo = 'criar' | 'entrar';


function IconeUser() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.premiumText} strokeWidth={1.9} strokeLinecap="round">
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 20c1-4 4-6 8-6s7 2 8 6" />
    </Svg>
  );
}

function IconeEmail() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.primaryDeep} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <Rect x={3} y={5} width={18} height={14} rx={3} />
      <Path d="M4 7l8 6 8-6" />
    </Svg>
  );
}

function IconeSenha() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.successText} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <Rect x={5} y={11} width={14} height={9} rx={3} />
      <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </Svg>
  );
}

export default function CriarConta() {
  const router = useRouter();
  const parametros = useLocalSearchParams<{ modo?: string }>();
  const [modo, setModo] = useState<Modo>(() => parametros.modo === 'entrar' ? 'entrar' : 'criar');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [aceite, setAceite] = useState(false);
  const [termosAbertos, setTermosAbertos] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // Depois do primeiro toque em Continuar, cada campo mostra o que falta nele.
  const [tentou, setTentou] = useState(false);
  const campoNome = useRef<TextInputInstance>(null);
  const campoEmail = useRef<TextInputInstance>(null);
  const campoSenha = useRef<TextInputInstance>(null);
  // Entrar com Apple só aparece no iPhone (App Store, diretriz 4.8).
  const [comApple, setComApple] = useState(false);

  useEffect(() => {
    appleDisponivel().then(setComApple);
  }, []);

  const criando = modo === 'criar';
  useEffect(() => {
    if (criando) void etapaCadastro('cadastro_iniciado');
  }, [criando]);

  const emailValido = /.+@.+\..+/.test(email.trim());
  const faltaNome = criando && nome.trim().length < 2 ? 'Escreva o seu nome.' : null;
  const faltaEmail = !email.trim() ? 'Escreva o seu e-mail.' : emailValido ? null : 'Confira o e-mail. Ele deve ser como voce@email.com.';
  // Ao entrar vale a senha que a pessoa já tem, mesmo de uma regra antiga.
  const faltaSenha = criando ? faltaNaSenhaNova(senha) : senha ? null : 'Digite a sua senha.';
  const faltaAceite = criando && !aceite ? 'Marque a caixa para aceitar os termos.' : null;

  async function enviar() {
    if (carregando) return;
    setErro(null);
    setAviso(null);
    if (faltaNome || faltaEmail || faltaSenha || faltaAceite) {
      setTentou(true);
      // Leva direto ao primeiro campo que falta.
      (faltaNome ? campoNome : faltaEmail ? campoEmail : faltaSenha ? campoSenha : null)?.current?.focus();
      return;
    }

    if (!supabaseConfigurado) {
      setErro('Configure o .env com as chaves do Supabase para continuar.');
      return;
    }

    setCarregando(true);
    try {
      if (criando) {
        const aceiteEm = new Date().toISOString();
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password: senha,
          options: {
            data: {
              full_name: nome.trim(),
              nome: nome.trim(),
              aceite_termos_em: aceiteEm,
            },
          },
        });
        if (error) throw error;

        void etapaCadastro('cadastro_enviado');

        // Com confirmação de e-mail ativada não há sessão ainda. O aceite dos
        // termos é gravado no perfil pelo servidor (trigger handle_new_user).
        if (!data.session) {
          setAviso('Enviamos um link de confirmação para o seu e-mail. Abra a mensagem para ativar a conta.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password: senha,
        });
        if (error) throw error;
        // Com sessão ativa o layout raiz redireciona sozinho para o Início.
      }
    } catch (e) {
      setErro(traduzirErro(textoDeErro(e)));
    } finally {
      setCarregando(false);
    }
  }

  async function esqueciSenha() {
    setErro(null);
    setAviso(null);
    if (!emailValido) {
      setErro('Digite o seu e-mail acima e toque de novo em "Esqueci minha senha".');
      return;
    }
    setCarregando(true);
    try {
      await pedirNovaSenha(email.trim());
      setAviso('Se houver uma conta com esse e-mail, enviamos um link para criar uma nova senha. Abra-o neste celular.');
    } catch (e) {
      setErro(traduzirErro(textoDeErro(e)));
    } finally {
      setCarregando(false);
    }
  }

  async function entrarApple() {
    setErro(null);
    setAviso(null);
    setCarregando(true);
    try {
      // Com sessão criada, o layout raiz troca a rota sozinho (e pede o aceite dos termos).
      await entrarComApple();
      void etapaCadastro('cadastro_enviado');
    } catch (e) {
      setErro(traduzirErro(textoDeErro(e)));
    } finally {
      setCarregando(false);
    }
  }

  async function entrarGoogle() {
    setErro(null);
    setAviso(null);

    if (!supabaseConfigurado) {
      setErro('Configure o .env com as chaves do Supabase para continuar.');
      return;
    }

    setCarregando(true);
    try {
      // Com sessão criada, o layout raiz troca a rota sozinho.
      await entrarComGoogle();
      void etapaCadastro('cadastro_enviado');
    } catch (e) {
      setErro(traduzirErro(textoDeErro(e)));
    } finally {
      setCarregando(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={estilos.tela}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <HeroiOnda icone="pata" subtitulo="PetLive" titulo={criando ? 'Criar conta' : 'Entrar'} onVoltar={() => router.back()} />

      <ScrollView
        contentContainerStyle={estilos.conteudo}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ControleSegmentado
          opcoes={['Criar conta', 'Entrar']}
          ativo={criando ? 0 : 1}
          onSelecionar={(indice) => {
            setModo(indice === 0 ? 'criar' : 'entrar');
            setTentou(false);
            setErro(null);
            setAviso(null);
          }}
        />

        {criando ? (
          <Campo
            rotulo="Nome"
            variante="roxo"
            icone={<IconeUser />}
            placeholder="Seu nome"
            autoCapitalize="words"
            autoComplete="name"
            ref={campoNome}
            returnKeyType="next"
            onSubmitEditing={() => campoEmail.current?.focus()}
            erro={tentou ? faltaNome : null}
            value={nome}
            onChangeText={setNome}
          />
        ) : null}

        <Campo
          rotulo="E-mail"
          variante="azul"
          icone={<IconeEmail />}
          placeholder="voce@email.com"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          ref={campoEmail}
          returnKeyType="next"
          onSubmitEditing={() => campoSenha.current?.focus()}
          erro={tentou ? faltaEmail : null}
          value={email}
          onChangeText={setEmail}
        />

        <Campo
          rotulo="Senha"
          variante="verde"
          icone={<IconeSenha />}
          placeholder={criando ? `Mínimo ${MINIMO_SENHA} caracteres` : 'Sua senha'}
          secureTextEntry
          autoComplete={criando ? 'new-password' : 'current-password'}
          ref={campoSenha}
          returnKeyType="done"
          onSubmitEditing={enviar}
          erro={tentou ? faltaSenha : null}
          value={senha}
          onChangeText={setSenha}
        />
        {criando && !(tentou && faltaSenha) ? <Text style={estilos.dicaSenha}>{REGRA_SENHA}</Text> : null}

        {!criando ? (
          <Pressable accessibilityRole="button" onPress={esqueciSenha} disabled={carregando} hitSlop={8} style={estilos.esqueci}>
            <Text style={estilos.linkTermos}>Esqueci minha senha</Text>
          </Pressable>
        ) : null}

        {criando ? (
          <View>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: aceite }}
              onPress={() => setAceite((atual) => !atual)}
              style={estilos.aceite}
              hitSlop={6}
            >
              <View style={[estilos.caixaAceite, tentou && !aceite && estilos.caixaAceiteErro, aceite && estilos.caixaAceiteAtiva]}>
                {aceite ? (
                  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                    <Path d="M5 12l5 5 9-10" stroke={colors.white} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                ) : null}
              </View>
              <Text style={estilos.textoAceite}>
                Aceito os termos de uso e o tratamento dos meus dados conforme a LGPD.
              </Text>
            </Pressable>

            {tentou && faltaAceite ? <Text style={estilos.erroAceite} accessibilityRole="alert">{faltaAceite}</Text> : null}

            <Pressable accessibilityRole="link" onPress={() => setTermosAbertos(true)} hitSlop={8}>
              <Text style={estilos.linkTermos}>Ler os termos de uso e a política de privacidade →</Text>
            </Pressable>
          </View>
        ) : null}

        {erro ? <Text style={estilos.erro}>{erro}</Text> : null}
        {aviso ? <Text style={estilos.aviso}>{aviso}</Text> : null}

        <View style={estilos.acoes}>
          <BotaoPrimario titulo="Continuar" onPress={enviar} carregando={carregando} />

          {comApple ? (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={28}
              onPress={entrarApple}
              style={estilos.apple}
            />
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continuar com Google"
            onPress={entrarGoogle}
            disabled={carregando}
            style={({ pressed }) => [estilos.google, pressed && { opacity: 0.7 }, carregando && { opacity: 0.5 }]}
          >
            <View style={estilos.googleG}>
              <Text style={estilos.googleGTexto}>G</Text>
            </View>
            <Text style={estilos.googleTexto}>Continuar com Google</Text>
          </Pressable>

          <Pressable
            accessibilityRole="link"
            onPress={() => Linking.openURL('https://petlive.app/lojistas').catch(() => undefined)}
            hitSlop={8}
          >
            <Text style={estilos.linkLojista}>Tenho uma loja ou clínica →</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={termosAbertos}
        animationType="slide"
        transparent
        onRequestClose={() => setTermosAbertos(false)}
      >
        <View style={estilos.fundoModal}>
          <View style={estilos.cartaoModal}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={estilos.tituloModal}>Termos de uso e privacidade</Text>

              {SECOES_TERMOS.map((secao) => (
                <View key={secao.titulo}>
                  <Text style={estilos.subtituloModal}>{secao.titulo}</Text>
                  <Text style={estilos.paragrafoModal}>{secao.paragrafo}</Text>
                </View>
              ))}

              <Text style={estilos.versaoModal}>{VERSAO_TERMOS_TEXTO}</Text>
            </ScrollView>

            <View style={estilos.acoesModal}>
              <BotaoPrimario
                titulo="Li e aceito os termos"
                onPress={() => {
                  setAceite(true);
                  setTermosAbertos(false);
                }}
              />
              <Pressable accessibilityRole="button" onPress={() => setTermosAbertos(false)} hitSlop={8}>
                <Text style={estilos.fecharModal}>Fechar sem aceitar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

/** Mensagens do Supabase em português, sem expor detalhes internos. */
function traduzirErro(mensagem: string): string {
  const m = mensagem.toLowerCase();
  if (m.includes('invalid login')) return 'E-mail ou senha incorretos.';
  if (m.includes('already registered')) return 'Este e-mail já tem uma conta. Use "Entrar".';
  if (m.includes('password should') || m.includes('weak')) return `Essa senha não foi aceita. ${REGRA_SENHA}`;
  if (m.includes('email not confirmed')) return 'Confirme o e-mail antes de entrar.';
  if (m.includes('unable to validate') || m.includes('provider')) return 'Falha no acesso com Google. Tente novamente.';
  if (m.includes('fetch') || m.includes('network')) return 'Sem conexão com o servidor. Verifique sua internet.';
  return 'Não foi possível continuar. Tente de novo em instantes.';
}

const estilos = StyleSheet.create({
  dicaSenha: { ...typography.small, color: colors.textMuted, marginTop: -4 },
  esqueci: { alignSelf: 'flex-end', marginTop: -4 },
  tela: {
    flex: 1,
    backgroundColor: colors.background,
  },
  // Versão 2: topo limpo, só o voltar (sem o azul e a onda).
  conteudo: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 28,
    gap: 14,
  },
  aceite: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  caixaAceite: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: colors.disabled,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  caixaAceiteErro: { borderWidth: 2, borderColor: colors.danger },
  erroAceite: { fontFamily: fontFamily.semiBold, fontSize: 14, lineHeight: 20, color: colors.danger, marginTop: 6, marginLeft: 34 },
  caixaAceiteAtiva: {
    backgroundColor: colors.black,
  },
  textoAceite: {
    ...typography.caption,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
    flex: 1,
  },
  linkTermos: {
    ...typography.caption,
    fontSize: 13,
    color: colors.primaryDeep,
    marginTop: spacing.xs,
    marginLeft: 34,
    textDecorationLine: 'underline',
  },
  fundoModal: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  cartaoModal: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    maxHeight: '86%',
  },
  tituloModal: {
    ...typography.h2,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  subtituloModal: {
    ...typography.bodyMedium,
    color: colors.text,
    marginTop: spacing.md,
    marginBottom: 2,
  },
  paragrafoModal: {
    ...typography.caption,
    fontSize: 14,
    lineHeight: 21,
    color: colors.textMuted,
  },
  versaoModal: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  acoesModal: {
    gap: spacing.sm,
    paddingTop: spacing.md,
  },
  fecharModal: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.sm,
  },
  erro: {
    ...typography.caption,
    color: colors.danger,
    backgroundColor: colors.dangerSurface,
    borderRadius: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  aviso: {
    ...typography.caption,
    color: colors.primaryDeep,
    backgroundColor: colors.primarySurface,
    borderRadius: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  acoes: {
    marginTop: 'auto',
    gap: 10,
    paddingTop: spacing.lg,
  },
  apple: { height: 56, width: '100%' },
  google: {
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleG: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.disabled,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleGTexto: {
    fontFamily: fontFamily.extraBold,
    fontSize: 13,
    color: colors.black,
  },
  googleTexto: {
    fontFamily: fontFamily.semiBold,
    fontSize: 15,
    color: colors.text,
  },
  linkLojista: {
    textAlign: 'center',
    fontSize: 13,
    fontFamily: fontFamily.semiBold,
    color: colors.textMuted,
    paddingTop: 2,
  },
});
