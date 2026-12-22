import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { alturaRodape, Aviso, Linha, Lista, RodapeFixo, SecaoRotulo } from '../../../src/components/Design';
import { HeroiOnda } from '../../../src/components/HeroiOnda';
import { mensagemDeErro } from '../../../src/lib/cacheOffline';
import { supabase } from '../../../src/lib/supabase';
import { MiniMapa } from '../../../src/mapa/MiniMapa';
import { doPet, oPet } from '../../../src/pets/artigo';
import { usePets } from '../../../src/pets/PetsProvider';
import { colors } from '../../../src/theme/colors';
import { fontFamily } from '../../../src/theme/typography';

type Local = { id: string; lat: number; lng: number; precisao_m: number | null; mensagem: string | null; criado_em: string };

function quando(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

/** Abre o ponto no app de mapas do aparelho. */
function abrirNoMapa(l: Local) {
  const url = Platform.OS === 'ios' ? `maps:?q=${l.lat},${l.lng}` : `geo:${l.lat},${l.lng}?q=${l.lat},${l.lng}`;
  Linking.openURL(url).catch(() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}`));
}

/**
 * Localização enviada por quem escaneou o QR da coleira (BUSINESS.md 5.6 e
 * fluxo 19.12). Os locais ficam 30 dias.
 */
export default function PetAchado() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { pets } = usePets();
  const pet = pets.find((p) => p.id === id);
  const [locais, setLocais] = useState<Local[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [leituras, setLeituras] = useState<string[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      Promise.resolve(
        supabase.from('qr_localizacoes').select('id, lat, lng, precisao_m, mensagem, criado_em').eq('pet_id', id).order('criado_em', { ascending: false }).limit(20),
      ).then(({ data, error }) => {
        if (error) setErro(mensagemDeErro(error.message));
        else setLocais((data ?? []) as Local[]);
      });
      // Leituras do QR (sem localização): só um complemento, então um erro aqui não bloqueia a tela.
      Promise.resolve(supabase.from('qr_leituras').select('criado_em').eq('pet_id', id).order('criado_em', { ascending: false }).limit(10)).then(({ data, error }) => {
        if (!error) setLeituras((data ?? []).map((l: { criado_em: string }) => l.criado_em));
      });
    }, [id]),
  );

  const [ultimo, ...anteriores] = locais ?? [];

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="local" subtitulo="QR da coleira" titulo={locais && locais.length === 0 ? `QR ${pet ? doPet(pet) : 'do pet'}` : `Acharam ${pet ? oPet(pet) : 'o pet'}`} />
      <ScrollView contentContainerStyle={[estilos.conteudo, ultimo && { paddingBottom: alturaRodape() + 12 }]} showsVerticalScrollIndicator={false}>
        {erro ? <Text style={estilos.erro} accessibilityRole="alert">{erro}</Text> : null}
        {!locais && !erro ? <ActivityIndicator color={colors.primaryDeep} style={estilos.carregando} /> : null}
        {locais && locais.length === 0 ? (
          <Text style={estilos.vazio}>Ninguém enviou localização pelo QR nos últimos 30 dias.</Text>
        ) : null}
        {ultimo ? (
          <>
            <MiniMapa altura={250} pontos={[{ id: ultimo.id, lat: ultimo.lat, lng: ultimo.lng, marca: 'pet' }]} onPonto={() => abrirNoMapa(ultimo)} />
            <Lista>
              <Linha
                icone="local"
                tom="perigo"
                titulo={`Último envio · ${quando(ultimo.criado_em)}`}
                sub={[ultimo.mensagem ? `“${ultimo.mensagem}”` : null, ultimo.precisao_m ? `Precisão de cerca de ${ultimo.precisao_m} m` : null].filter(Boolean).join('\n')}
                linhasSub={6}
              />
            </Lista>
          </>
        ) : null}
        {leituras.length ? (
          <Aviso
            tom="azul"
            icone="qr"
            titulo={`QR lido ${leituras.length === 1 ? '1 vez' : `${leituras.length}${leituras.length === 10 ? '+' : ''} vezes`} nos últimos 30 dias`}
            sub={`Última leitura: ${quando(leituras[0])}. A leitura avisa você, mas não mostra onde a pessoa está: a posição só chega se ela tocar em enviar.`}
          />
        ) : null}
        {anteriores.length ? <SecaoRotulo texto="Envios anteriores" /> : null}
        {anteriores.length ? (
          <Lista>
            {anteriores.map((l) => (
              <Linha key={l.id} icone="local" titulo={quando(l.criado_em)} sub={l.mensagem} onPress={() => abrirNoMapa(l)} />
            ))}
          </Lista>
        ) : null}
        <Text style={estilos.nota}>
          Quem achou não vê seu telefone se você não liberou no QR. Combine a devolução em um lugar público e movimentado.
        </Text>
      </ScrollView>
      {ultimo ? <RodapeFixo titulo="Abrir no mapa" onPress={() => abrirNoMapa(ultimo)} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 32, gap: 12 },
  erro: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.danger },
  carregando: { marginTop: 24 },
  vazio: { fontFamily: fontFamily.regular, fontSize: 14, color: colors.textMuted, backgroundColor: colors.surface, borderRadius: 24, padding: 16 },
  nota: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, paddingHorizontal: 4 },
});
