import { CaixaFoto } from '../../src/components/CaixaFoto';
import { PILULA, Aviso, RotuloCampo } from '../../src/components/Design';
import { Campo } from '../../src/components/Campo';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../src/auth/AuthProvider';
import { Tocavel } from '../../src/components/Animacoes';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { HeroiOnda } from '../../src/components/HeroiOnda';
import { configurarPerfil, publicar } from '../../src/comunidade/comunidade';
import { AvatarPet } from '../../src/pets/AvatarPet';
import { escolherFoto, type AtivoFoto } from '../../src/pets/CampoFoto';
import { doPet } from '../../src/pets/artigo';
import { usePets } from '../../src/pets/PetsProvider';
import { colors } from '../../src/theme/colors';
import { fontFamily } from '../../src/theme/typography';
import { textoDeErro } from '../../src/lib/erros';

/** Novo post na comunidade: pet, foto e legenda. */
export default function NovoPost() {
  const { user } = useAuth();
  const { pets, petAtivo } = usePets();
  const [petId, setPetId] = useState(petAtivo?.id ?? pets[0]?.id ?? '');
  const [foto, setFoto] = useState<AtivoFoto | null>(null);
  const [legenda, setLegenda] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pet = pets.find((p) => p.id === petId);

  async function enviar() {
    if (!user || !pet || !foto) return;
    setEnviando(true);
    setErro(null);
    try {
      await publicar(user.id, pet.id, foto, legenda);
      router.back();
    } catch (e) {
      const msg = textoDeErro(e);
      if (msg.includes('perfil público') && pet.tutor_id === user.id) {
        // Perfil desligado: pergunta antes de tornar o pet visível.
        Alert.alert(`Ligar o perfil público ${doPet(pet)}?`, 'Quem tem conta no PetLive passa a ver a foto, a raça, a idade e a cidade do pet, e os posts. Você pode desligar quando quiser.', [
          { text: 'Agora não', style: 'cancel' },
          {
            text: 'Ligar e publicar',
            onPress: () =>
              configurarPerfil(pet.id, true, '', true)
                .then(() => publicar(user.id, pet.id, foto, legenda))
                .then(() => router.back(), (e2: Error) => setErro(e2.message)),
          },
        ]);
      } else {
        setErro(msg);
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda icone="camera" subtitulo="Comunidade" titulo="Novo post" />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {pets.length > 1 ? (
          <>
          <RotuloCampo texto="Quem aparece?" />
          <View style={estilos.pets}>
            {pets.map((p) => (
              <Tocavel key={p.id} accessibilityRole="radio" accessibilityState={{ selected: p.id === petId }} onPress={() => setPetId(p.id)} style={[estilos.pet, p.id === petId && estilos.petAtivo]}>
                <AvatarPet especie={p.especie} foto={p.foto_url} size={32} />
                <Text style={[estilos.petNome, p.id === petId && estilos.textoClaro]}>{p.nome}</Text>
              </Tocavel>
            ))}
          </View>
          </>
        ) : null}
        <CaixaFoto titulo="Escolher foto" sub={null} uri={foto?.uri} alturaFoto={300} onPress={() => escolherFoto('galeria', true).then((f) => f && setFoto(f))} />
        <Tocavel accessibilityRole="button" onPress={() => escolherFoto('camera', true).then((f) => f && setFoto(f))} style={estilos.camera}>
          <Text style={estilos.cameraTexto}>Tirar foto agora</Text>
        </Tocavel>
        <Campo rotulo="Legenda" value={legenda} onChangeText={setLegenda} placeholder={`${pet?.nome ?? 'Seu pet'} no parque hoje`} multiline maxLength={500} />
        <Aviso titulo="Cuidado com a privacidade" sub="Não publique fotos de pessoas sem autorização nem dados como endereço ou telefone." />
        {erro ? <Text style={estilos.erro} accessibilityRole="alert">{erro}</Text> : null}
      </ScrollView>
      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Publicar" carregando={enviando} desabilitado={!foto || !pet} onPress={enviar} />
      </View>
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  pets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pet: { ...PILULA.base, paddingLeft: 5, gap: 8 },
  petAtivo: PILULA.ativa,
  petNome: PILULA.texto,
  textoClaro: PILULA.textoAtivo,
  camera: { alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 6 },
  cameraTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  erro: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.danger },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
});
