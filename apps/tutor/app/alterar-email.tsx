import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../src/auth/AuthProvider';
import { Campo } from '../src/components/Campo';
import { alturaRodape, Aviso, Linha, Lista, RodapeFixo } from '../src/components/Design';
import { HeroiOnda } from '../src/components/HeroiOnda';
import { Icone } from '../src/components/Icone';
import { solicitarTrocaEmail, validarTrocaEmail } from '../src/perfil/email';
import { colors } from '../src/theme/colors';
import { fontFamily } from '../src/theme/typography';
import { textoDeErro } from '../src/lib/erros';

export default function AlterarEmail() {
  const { user } = useAuth();
  return user ? <Formulario key={user.id} tutorId={user.id} /> : null;
}

function Formulario({ tutorId }: { tutorId: string }) {
  const { user, atualizarUsuario } = useAuth();
  const [novo, setNovo] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  const [solicitado, setSolicitado] = useState(false);
  const trava = useRef(false);
  const ativo = useRef(true);
  useEffect(() => { ativo.current = true; return () => { ativo.current = false; }; }, []);

  async function executar(verificar: boolean) {
    if (trava.current) return;
    const problema = verificar ? null : validarTrocaEmail(user?.email ?? '', novo, confirmacao);
    setErro(problema ?? '');
    if (problema) return;
    trava.current = true;
    setOcupado(true);
    setMensagem('');
    try {
      if (verificar) {
        const conta = await atualizarUsuario();
        if (!ativo.current || conta?.id !== tutorId) return;
        setMensagem(conta.email?.toLowerCase() === novo.trim().toLowerCase()
          ? 'E-mail confirmado e atualizado.'
          : 'A confirmação ainda está pendente. Confira as mensagens no endereço novo e no atual, inclusive o spam.');
      } else {
        const conta = await solicitarTrocaEmail(tutorId, novo);
        if (!ativo.current || conta?.id !== tutorId) return;
        setSolicitado(true);
        setMensagem('Solicitação aceita. Siga as instruções de confirmação recebidas por e-mail. Depois volte e toque em Verificar confirmação.');
      }
    } catch (e) {
      if (ativo.current) setErro(textoDeErro(e, 'Não foi possível concluir. Tente novamente.'));
    } finally {
      trava.current = false;
      if (ativo.current) setOcupado(false);
    }
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda icone="envelope" subtitulo="Editar perfil" titulo="Alterar e-mail" />
      <ScrollView contentContainerStyle={[estilos.conteudo, { paddingBottom: alturaRodape(solicitado) + 12 }]} keyboardShouldPersistTaps="handled">
        <Lista>
          <Linha icone="envelope" titulo="E-mail atual" sub={user?.email ?? '—'} />
        </Lista>
        <Campo rotulo="Novo e-mail" placeholder="voce@email.com" icone={<Icone nome="envelope" size={20} />} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={254} editable={!ocupado && !solicitado} value={novo} onChangeText={setNovo} />
        <Campo rotulo="Repita o novo e-mail" placeholder="voce@email.com" icone={<Icone nome="envelope" size={20} />} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={254} editable={!ocupado && !solicitado} value={confirmacao} onChangeText={setConfirmacao} />
        {erro ? <Text style={estilos.erro} accessibilityRole="alert">{erro}</Text> : null}
        <View accessibilityLiveRegion="polite">
          <Aviso
            tom="azul"
            icone="envelope"
            titulo={solicitado ? 'Confira seu e-mail' : 'Vamos enviar uma confirmação'}
            sub={mensagem || 'O e-mail só muda depois que você tocar no link. Até lá, o atual continua valendo.'}
          />
        </View>
      </ScrollView>
      <RodapeFixo
        titulo={solicitado ? 'Verificar confirmação' : 'Enviar confirmação'}
        carregando={ocupado}
        onPress={() => executar(solicitado)}
        secundario={solicitado && !ocupado ? 'Solicitar novamente' : undefined}
        onSecundario={() => { setSolicitado(false); setMensagem(''); }}
      />
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, gap: 14 },
  erro: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.danger },
});
