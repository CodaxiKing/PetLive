import { CaixaFoto } from '../../../src/components/CaixaFoto';
import { PILULA, Aviso, RotuloCampo } from '../../../src/components/Design';
import { Campo } from '../../../src/components/Campo';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../../src/auth/AuthProvider';
import { Tocavel } from '../../../src/components/Animacoes';
import { BotaoPrimario } from '../../../src/components/BotaoPrimario';
import { HeroiOnda } from '../../../src/components/HeroiOnda';
import { Interruptor } from '../../../src/components/Interruptor';
import { avistar, enviarFotoAvistamento, posicaoAtual } from '../../../src/perdido/perdido';
import { escolherFoto, type AtivoFoto } from '../../../src/pets/CampoFoto';
import { colors } from '../../../src/theme/colors';
import { fontFamily } from '../../../src/theme/typography';
import { textoDeErro } from '../../../src/lib/erros';

const QUANDO = [
  { rotulo: 'Agora', min: 0 },
  { rotulo: 'Há 15 min', min: 15 },
  { rotulo: 'Há 1 h', min: 60 },
];

/** Vi este pet (protótipo PerdidoVisto, tela 66): o tutor recebe o ponto, nunca o telefone de quem avisou. */
export default function ViEstePet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [quando, setQuando] = useState(0);
  const [mensagem, setMensagem] = useState('');
  const [comigo, setComigo] = useState(false);
  const [foto, setFoto] = useState<AtivoFoto | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar() {
    if (!id || !user) return;
    setErro(null);
    setEnviando(true);
    try {
      // A localização só é lida agora, no toque em Enviar.
      const { lat, lng } = await posicaoAtual();
      const caminho = foto ? await enviarFotoAvistamento(user.id, foto) : null;
      await avistar(id, lat, lng, new Date(Date.now() - QUANDO[quando].min * 60000), mensagem, comigo, caminho);
      Alert.alert('Aviso enviado', 'O tutor recebeu onde você viu o pet. Obrigado por ajudar!');
      router.back();
    } catch (e) {
      setErro(textoDeErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda icone="local" tema="sos" subtitulo="Pet perdido" titulo="Vi este pet" />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Aviso tom="azul" icone="local" titulo="Sua localização de agora" sub="Vai junto quando você tocar em Enviar." />
        <RotuloCampo texto="Quando você viu" />
        <View style={estilos.chips}>
          {QUANDO.map((q, i) => (
            <Tocavel key={q.rotulo} accessibilityRole="radio" accessibilityState={{ selected: i === quando }} onPress={() => setQuando(i)} style={[estilos.chip, i === quando && estilos.chipAtivo]}>
              <Text style={[estilos.chipTexto, i === quando && estilos.textoClaro]}>{q.rotulo}</Text>
            </Tocavel>
          ))}
        </View>
        <Campo rotulo="Mensagem para o tutor" value={mensagem} onChangeText={setMensagem} placeholder="Ex.: correu para a rua de trás" multiline maxLength={300} />
        <CaixaFoto titulo="Adicionar foto" uri={foto?.uri} onPress={() => escolherFoto('camera', false).then((f) => f && setFoto(f))} />
        <View style={estilos.linha}>
          <View style={estilos.flex}>
            <Text style={estilos.linhaTitulo}>O pet está comigo</Text>
            <Text style={estilos.linhaSub}>Avisa o tutor para vir buscar.</Text>
          </View>
          <Interruptor ligado={comigo} rotulo="O pet está comigo" onToggle={() => setComigo((v) => !v)} />
        </View>
        <Text style={estilos.nota}>Seu nome e seu telefone não vão para o tutor.</Text>
        {erro ? <Text style={estilos.erro} accessibilityRole="alert">{erro}</Text> : null}
      </ScrollView>
      <View style={estilos.rodape}>
        <BotaoPrimario fundo={colors.emergency} titulo="Enviar" carregando={enviando} onPress={enviar} />
      </View>
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: PILULA.base,
  chipAtivo: PILULA.ativa,
  chipTexto: PILULA.texto,
  textoClaro: PILULA.textoAtivo,
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 24, padding: 14 },
  linhaTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  linhaSub: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.textMuted },
  nota: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.textMuted, paddingHorizontal: 4 },
  erro: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.danger },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
});
