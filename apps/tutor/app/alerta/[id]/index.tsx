import { Aviso, Linha, Lista } from '../../../src/components/Design';
import { HeroiOnda } from '../../../src/components/HeroiOnda';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';
import { Tocavel } from '../../../src/components/Animacoes';
import { BotaoPrimario } from '../../../src/components/BotaoPrimario';
import { Mascote } from '../../../src/components/Mascote';
import { mensagemDeErro } from '../../../src/lib/cacheOffline';
import { abrirAlerta, distanciaKm, haQuanto, textoDistancia, type Alerta } from '../../../src/perdido/perdido';
import { colors } from '../../../src/theme/colors';
import { fontFamily } from '../../../src/theme/typography';
import { textoDeErro } from '../../../src/lib/erros';

/** Alerta de pet perdido para quem está perto (protótipo PerdidoAlerta, tela 65). */
export default function AlertaPerdido() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [alerta, setAlerta] = useState<Alerta | null>(null);
  const [distancia, setDistancia] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      abrirAlerta(id).then(setAlerta, (e: unknown) => setErro(mensagemDeErro(textoDeErro(e))));
    }, [id]),
  );

  // Distância só com a permissão já dada (não pede de novo aqui).
  useEffect(() => {
    if (!alerta || !alerta.encontrado || !('lat' in alerta)) return;
    let vivo = true;
    Location.getForegroundPermissionsAsync()
      .then(async ({ granted }) => {
        if (!granted) return;
        const p = await Location.getLastKnownPositionAsync();
        if (vivo && p) setDistancia(distanciaKm(p.coords.latitude, p.coords.longitude, alerta.lat, alerta.lng));
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [alerta]);

  if (!alerta) {
    return (
      <View style={[estilos.tela, estilos.centro]}>
        {erro ? <Text style={estilos.texto}>{erro}</Text> : <ActivityIndicator color={colors.primaryDeep} />}
      </View>
    );
  }
  if (!alerta.encontrado || !('pet' in alerta) || alerta.status !== 'ativo') {
    const fim = alerta.encontrado && alerta.status === 'encontrado';
    return (
      <View style={[estilos.tela, estilos.centro]}>
        <Text style={estilos.fimTitulo}>{fim ? 'O pet já foi encontrado' : 'Este alerta foi encerrado'}</Text>
        <Text style={estilos.texto}>{fim ? 'Obrigado por ajudar a procurar.' : 'O tutor encerrou o alerta.'}</Text>
        <View style={estilos.voltar}>
          <BotaoPrimario titulo="Voltar" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  const telefone = alerta.telefone?.replace(/\D/g, '') ?? '';
  return (
    <View style={estilos.tela}>
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <HeroiOnda
          tema="sos"
          subtitulo="Alerta perto de você"
          titulo={`Procura-se: ${alerta.pet.nome}`}
          figura={
            <View style={estilos.retrato}>
              {alerta.pet.foto_url ? <Image source={{ uri: alerta.pet.foto_url }} style={estilos.foto} accessibilityElementsHidden /> : <Mascote especie={alerta.pet.especie} size={80} />}
            </View>
          }
        />
        <View style={estilos.corpo}>
          <View style={estilos.fotoCaixa}>
            {alerta.pet.foto_url ? (
              <Image source={{ uri: alerta.pet.foto_url }} style={estilos.foto} accessibilityLabel={`Foto de ${alerta.pet.nome}`} />
            ) : (
              <Mascote especie={alerta.pet.especie} size={180} />
            )}
          </View>
          <Lista>
            <Linha icone="local" tom="perigo" titulo={`Sumiu ${haQuanto(alerta.visto_em)}`} sub={distancia !== null ? `A ${textoDistancia(distancia)} de você` : null} />
            <Linha
              icone="pata"
              tom="perigo"
              titulo={[alerta.pet.especie === 'gato' ? 'Gato' : 'Cão', alerta.pet.raca, alerta.pet.cor].filter(Boolean).join(', ')}
            />
          </Lista>
          {alerta.mensagem ? <Text style={estilos.recado}>“{alerta.mensagem}”</Text> : null}
          <Aviso titulo="Não persiga" sub="O pet pode se assustar e fugir. Avise o tutor e, se puder, fique de olho de longe." />
        </View>
      </ScrollView>
      <View style={estilos.rodape}>
        <BotaoPrimario fundo={colors.emergency} titulo="Vi este pet" onPress={() => router.push(`/alerta/${alerta.id}/visto`)} />
        <View style={estilos.acoes}>
          {telefone ? (
            <Tocavel accessibilityRole="button" onPress={() => Linking.openURL(`tel:${telefone}`)} estiloExterno={estilos.celula} style={estilos.acao}>
              <Text style={estilos.acaoTexto}>Ligar para o tutor</Text>
            </Tocavel>
          ) : null}
          <Tocavel
            accessibilityRole="button"
            onPress={() => Share.share({ message: `${alerta.pet.nome} está perdido e sumiu ${haQuanto(alerta.visto_em)} perto daqui. Se vir, avise pelo PetLive.` })}
            estiloExterno={estilos.celula} style={estilos.acao}
          >
            <Text style={estilos.acaoTexto}>Compartilhar</Text>
          </Tocavel>
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  centro: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  conteudo: { paddingBottom: 24 },
  corpo: { paddingHorizontal: 20, paddingTop: 6, gap: 14 },
  retrato: { width: 96, height: 96, borderRadius: 48, borderWidth: 5, borderColor: colors.white, backgroundColor: colors.healthSurface, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  fotoCaixa: { height: 260, borderRadius: 24, backgroundColor: colors.healthSurface, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  foto: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  recado: { fontFamily: fontFamily.medium, fontSize: 16, lineHeight: 24, color: colors.black },
  texto: { fontFamily: fontFamily.regular, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  fimTitulo: { fontFamily: fontFamily.bold, fontSize: 20, color: colors.black, textAlign: 'center' },
  voltar: { alignSelf: 'stretch', marginTop: 16 },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, gap: 10 },
  acoes: { flexDirection: 'row', gap: 10 },
  celula: { flex: 1, minWidth: 0 },
  acao: { height: 52, borderRadius: 26, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  acaoTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
});
