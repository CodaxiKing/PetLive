import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import type { PontoPasseio } from './passeio';
import { geometriaPasseio, limitesMapaPasseio } from './resumo';
import { TrajetoPasseio } from './TrajetoPasseio';
import { ESTILOS_MAPA } from '../mapa/estilosMapa';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';

/** Zoom de rua para acompanhar o passeio ao vivo. */
const ZOOM_AO_VIVO = 16.5;

/**
 * Mapa de ruas do passeio (MapLibre + OpenFreeMap). `aoVivo`: durante a
 * gravação a câmera segue o último ponto GPS e o marcador final vira "Você";
 * fora dela, enquadra o trajeto inteiro. Sem internet, o desenho do trajeto.
 */
export const MapaPasseio = memo(function MapaPasseio({ pontos, aoVivo = false }: { pontos: PontoPasseio[]; aoVivo?: boolean }) {
  const [falhou, setFalhou] = useState(false), [desenho, setDesenho] = useState(false);
  const camera = useRef<CameraRef>(null);
  // Estilo de reserva quando o servidor de tiles principal falha; o desenho só depois do último.
  const [estilo, setEstilo] = useState(0);
  const geometria = useMemo(() => geometriaPasseio(pontos), [pontos]);
  const limites = useMemo(() => limitesMapaPasseio(pontos), [pontos]);
  const ultimo = pontos.at(-1);

  // Segue o ponto novo sem mexer no zoom (a pessoa pode ter dado pinça).
  useEffect(() => {
    if (!aoVivo || !ultimo) return;
    // easeTo é tipado como void, mas devolve a promessa nativa; o ref nulo
    // (mapa ainda abrindo) lança na hora. Nenhum dos dois pode derrubar a gravação.
    try {
      const animacao = camera.current?.easeTo({ center: [ultimo.lng, ultimo.lat], duration: 800 }) as unknown as Promise<void> | undefined;
      void animacao?.catch?.(() => undefined);
    } catch { /* o próximo ponto tenta de novo */ }
  }, [aoVivo, ultimo?.lat, ultimo?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!limites || !ultimo) {
    return aoVivo ? null : <Text style={s.texto}>Este passeio não tem pontos GPS para mostrar no mapa.</Text>;
  }
  const primeiro = pontos[0];
  return <View style={{ gap: 8 }}>
    <Text style={s.texto}>O mapa de ruas usa internet. {aoVivo ? 'Sem conexão, o passeio continua gravando e o trajeto aparece em desenho.' : 'O desenho do trajeto salvo também funciona sem conexão.'}</Text>
    {Platform.OS === 'web' || falhou || desenho ? <>
      {falhou ? <Text style={s.texto}>O mapa não carregou. Seu trajeto continua salvo.</Text> : null}
      <TrajetoPasseio pontos={pontos} />
    </> : <View style={s.mapa}>
      {/* Dentro de telas com rolagem: no Android o GLSurfaceView padrão não acompanha
          a rolagem nem respeita o canto arredondado (o mapa "fica parado" por cima da
          tela ou aparece preto); o TextureView acompanha. Sem arrastar com um dedo,
          a rolagem da página continua funcionando por cima do mapa; o zoom de pinça fica. */}
      <Map key={estilo} style={StyleSheet.absoluteFill} androidView="texture" mapStyle={ESTILOS_MAPA[estilo]} logo={false} attribution compass={false} dragPan={false} touchPitch={false} touchRotate={false} onDidFailLoadingMap={() => { if (estilo + 1 < ESTILOS_MAPA.length) setEstilo(estilo + 1); else setFalhou(true); }}>
        <Camera ref={camera} maxZoom={18} initialViewState={aoVivo
          ? { center: [ultimo.lng, ultimo.lat], zoom: ZOOM_AO_VIVO }
          : { bounds: limites, padding: { top: 30, right: 30, bottom: 30, left: 30 } }} />
        {geometria.geometry.coordinates.length ? <GeoJSONSource id="trajeto-passeio" data={geometria}>
          <Layer id="linha-passeio" type="line" paint={{ 'line-color': colors.primaryDeep, 'line-width': 4 }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
        </GeoJSONSource> : null}
        <Marker id="inicio-passeio" lngLat={[primeiro.lng, primeiro.lat]}><View style={s.marcador}><Text style={s.rotulo}>Início</Text></View></Marker>
        {/* A key separa os dois: o Marker lança erro se o id mudar, e pausar derrubava a tela. */}
        {aoVivo
          ? <Marker key="atual" id="atual-passeio" lngLat={[ultimo.lng, ultimo.lat]} anchor="center"><View accessibilityLabel="Você está aqui" style={s.ponto} /></Marker>
          : pontos.length > 1 ? <Marker key="fim" id="fim-passeio" lngLat={[ultimo.lng, ultimo.lat]}><View style={s.marcador}><Text style={s.rotulo}>Fim</Text></View></Marker> : null}
      </Map>
    </View>}
    {Platform.OS !== 'web' ? <Pressable accessibilityRole="button" style={s.acao} onPress={() => { if (falhou) { setFalhou(false); setDesenho(false); setEstilo(0); } else setDesenho(!desenho); }}><Text style={s.link}>{falhou ? 'Tentar carregar mapa novamente' : desenho ? 'Ver mapa de ruas' : 'Ver desenho sem mapa de ruas'}</Text></Pressable> : null}
  </View>;
});

const s = StyleSheet.create({
  mapa: { height: 260, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface },
  texto: { ...typography.body, color: colors.textMuted }, acao: { minHeight: 48, justifyContent: 'center' },
  link: { ...typography.bodyMedium, color: colors.primaryDeep },
  marcador: { backgroundColor: colors.primaryDeep, borderRadius: 16, padding: 6 },
  rotulo: { ...typography.captionMedium, color: colors.white },
  ponto: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.primaryDeep, borderWidth: 3, borderColor: colors.white },
});
