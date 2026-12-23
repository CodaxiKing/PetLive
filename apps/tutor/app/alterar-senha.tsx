import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../src/auth/AuthProvider';
import { Campo } from '../src/components/Campo';
import { alturaRodape, RodapeFixo } from '../src/components/Design';
import { HeroiOnda } from '../src/components/HeroiOnda';
import { Icone } from '../src/components/Icone';
import { MINIMO_SENHA } from '../src/auth/regraSenha';
import { temSenha, trocarSenha, validarTrocaSenha } from '../src/perfil/senha';
import { colors } from '../src/theme/colors';
import { fontFamily } from '../src/theme/typography';
import { textoDeErro } from '../src/lib/erros';

/**
 * Alterar senha (Editar perfil › Alterar senha): confirma a senha atual e
 * grava a nova. Contas que entram só com Google ou Apple não têm senha.
 */
export default function AlterarSenha() {
  const { user } = useAuth();
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar() {
    if (salvando || !user?.email) return;
    const problema = validarTrocaSenha(atual, nova, confirmacao);
    setErro(problema);
    if (problema) return;
    setSalvando(true);
    try {
      await trocarSenha(user.email, atual, nova);
      Alert.alert('Senha alterada', 'Use a senha nova na próxima vez que entrar.');
      router.back();
    } catch (e) {
      setErro(textoDeErro(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda icone="cadeado" subtitulo="Editar perfil" titulo="Alterar senha" />
      <ScrollView contentContainerStyle={[estilos.conteudo, { paddingBottom: alturaRodape() + 12 }]} keyboardShouldPersistTaps="handled">
        {temSenha(user) ? (
          <>
            <Campo rotulo="Senha atual" placeholder="Digite a senha atual" icone={<Icone nome="cadeado" size={20} />} secureTextEntry autoComplete="current-password" value={atual} onChangeText={setAtual} />
            <Campo
              rotulo="Senha nova"
              icone={<Icone nome="cadeado" size={20} />}
              placeholder={`Mínimo ${MINIMO_SENHA} caracteres`}
              secureTextEntry
              autoComplete="new-password"
              value={nova}
              onChangeText={setNova}
            />
            <Campo rotulo="Repita a senha nova" placeholder="Digite de novo" icone={<Icone nome="cadeado" size={20} />} secureTextEntry autoComplete="new-password" value={confirmacao} onChangeText={setConfirmacao} />
            {erro ? (
              <Text style={estilos.erro} accessibilityRole="alert">
                {erro}
              </Text>
            ) : null}
            <Text style={estilos.texto}>Esqueceu a senha atual? Saia da conta e use Entrar › Esqueci minha senha.</Text>
          </>
        ) : (
          <Text style={estilos.texto}>Você entra com Google ou Apple, então não há senha do PetLive para trocar.</Text>
        )}
      </ScrollView>
      {temSenha(user) ? <RodapeFixo titulo="Salvar senha" onPress={salvar} carregando={salvando} /> : null}
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, gap: 14 },
  texto: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  erro: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.danger },
});
