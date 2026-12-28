import { useEffect, useImperativeHandle, useRef, useState, type ComponentRef, type Ref } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import * as Location from 'expo-location';
import { Camera, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import type MapView from 'react-native-maps';
import { MAPA_GOOGLE, type CategoriaLugar } from './lugares';
import { PinLugar } from './PinLugar';
import { PinEvento } from './PinEvento';
import { PinOcorrencia, type MarcaMapa } from './PinOcorrencia';
import { PontoUsuario } from './PontoUsuario';
import { useAnimacaoDestaque, useDestaques } from './useDestaques';
import { destaqueVigente } from './destaques';
import { useFotosLugares } from './useFotosLugares';

import { ESTILOS_MAPA } from './estilosMapa';

/**
 * Mapa do Google só com os lugares do Google (termos do Google Maps
 * Platform: conteúdo do Places aparece sobre o mapa do Google) e com a
 * chave do Maps SDK no build (app.config.js). Fora isso, OpenStreetMap.
 * A mesma trava (lugares.ts) decide de onde vêm os lugares.
 */
export { MAPA_GOOGLE };

// Só carrega o react-native-maps com o mapa do Google ligado: o import já
// procura o módulo nativo, e binários sem ele (OTA para builds antigos) quebrariam.
const Google = MAPA_GOOGLE
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('react-native-maps') as typeof import('react-native-maps'))
  : null;

export type PinMapa = { id: string; lat: number; lng: number; categoria: CategoriaLugar; outras_categorias?: CategoriaLugar[]; evento?: boolean; /** Pet perdido ou achado: círculo simples, centrado no ponto. */ marca?: MarcaMapa };

export type ControleMapa = {
  /** Move a câmera até o ponto, com animação. */
  irPara: (ponto: { lat: number; lng: number }, zoom: number, duracaoMs?: number) => void;
  /** Onde o GPS diz que a pessoa está agora (o ponto azul), se já chegou. */
  posicaoUsuario: () => { lat: number; lng: number } | null;
};

/**
 * Posição ao vivo para o ponto azul: acompanha o GPS enquanto o mapa está
 * na tela (só com a permissão já dada; quem pede é a tela do mapa).
 */
function usePosicaoAoVivo(ativo: boolean) {
  const [ponto, setPonto] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    let assinatura: Location.LocationSubscription | null = null;
    Location.getForegroundPermissionsAsync()
      .then(({ granted }) =>
        granted && vivo
          ? Location.watchPositionAsync(
              { accuracy: Location.Accuracy.High, distanceInterval: 3, timeInterval: 2000 },
              (p) => setPonto({ lat: p.coords.latitude, lng: p.coords.longitude }),
            )
          : null,
      )
      .then((s) => {
        if (vivo) assinatura = s;
        else s?.remove();
      })
      // GPS desligado: o mapa segue sem o ponto.
      .catch(() => undefined);
    return () => {
      vivo = false;
      assinatura?.remove();
    };
  }, [ativo]);

  return ativo ? ponto : null;
}

type Props = {
  centro: { lat: number; lng: number };
  zoom: number;
  pins: PinMapa[];
  selecionado?: string | null;
  onPin?: (id: string) => void;
  /** Toque no mapa fora dos pins. */
  onToqueMapa?: () => void;
  onSelecionarPonto?: (ponto: { lat: number; lng: number }) => void;
  /** Falso na ficha do lugar: mapa parado, só para mostrar o ponto. */
  interativo?: boolean;
  mostrarUsuario?: boolean;
  /** Onde fica o crédito "© OpenStreetMap" (padrão: canto de baixo à esquerda). */
  posicaoCredito?: StyleProp<ViewStyle>;
  /** Mapa do Google com lugares de dados abertos na lista: mostra o crédito do OSM. */
  creditoOsm?: boolean;
  /** Mapa coberto por outros elementos: mantém o centro e o logo do Google na parte à vista. */
  margens?: { top: number; bottom: number };
  ref?: Ref<ControleMapa>;
};

/** Zoom do MapLibre e do Google seguem a mesma escala (níveis de tile). */
export function MapaLugares({
  centro,
  zoom,
  pins,
  selecionado,
  onPin,
  onToqueMapa,
  onSelecionarPonto,
  interativo = true,
  mostrarUsuario = false,
  posicaoCredito,
  creditoOsm = false,
  margens,
  ref,
}: Props) {
  const camera = useRef<CameraRef>(null);
  // Estilo de reserva quando o servidor de tiles principal falha.
  const [estilo, setEstilo] = useState(0);
  const destaques = useDestaques(pins.filter((p) => !p.evento && !p.marca).map((p) => p.id));
  const fotos = useFotosLugares(pins.filter((p) => !p.evento && !p.marca).map((p) => p.id));
  const animarCoroa = useAnimacaoDestaque();
  // No Google o ponto azul é o nativo (showsUserLocation).
  const usuario = usePosicaoAoVivo(mostrarUsuario);
  const google = useRef<MapView>(null);
  // Google no Android desenha o pin como imagem: acompanha as mudanças só
  // logo depois de os pins chegarem (com o desenho pronto), depois congela.
  const [redesenhar, setRedesenhar] = useState(true);
  const assinaturaPins = pins.map((p) => `${p.id}:${destaqueVigente(destaques, p.id)}:${fotos[p.id] ? 1 : 0}`).join(',');

  useEffect(() => {
    if (!MAPA_GOOGLE) return;
    const religar = setTimeout(() => setRedesenhar(true), 0);
    const congelar = setTimeout(() => setRedesenhar(false), 800);
    return () => {
      clearTimeout(religar);
      clearTimeout(congelar);
    };
  }, [assinaturaPins]);

  useImperativeHandle(ref, () => ({
    irPara(ponto, zoomAlvo, duracaoMs = 350) {
      if (MAPA_GOOGLE) {
        google.current?.animateCamera(
          { center: { latitude: ponto.lat, longitude: ponto.lng }, zoom: zoomAlvo },
          { duration: duracaoMs },
        );
      } else {
        camera.current?.easeTo({ center: [ponto.lng, ponto.lat], zoom: zoomAlvo, duration: duracaoMs });
      }
    },
    posicaoUsuario: () => usuario,
  }));

  // ODbL: o crédito do OpenStreetMap precisa ficar visível no mapa, mas pode
  // ser discreto: texto pequeno, sem caixa, no canto oposto ao logo do Google.
  const credito = (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="Dados do mapa: OpenStreetMap"
      onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright').catch(() => undefined)}
      hitSlop={6}
      style={[estilos.credito, posicaoCredito ?? estilos.creditoPadrao]}
    >
      <Text style={estilos.creditoTexto} allowFontScaling={false}>
        © OpenStreetMap
      </Text>
    </Pressable>
  );

  if (Google) {
    const { default: MapaGoogle, PROVIDER_GOOGLE } = Google;
    return (
      <View style={StyleSheet.absoluteFill}>
      <MapaGoogle
        ref={google}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        initialCamera={{ center: { latitude: centro.lat, longitude: centro.lng }, zoom, heading: 0, pitch: 0 }}
        onPress={(e) => {
          // No Google o toque no pin também chega ao mapa, marcado.
          if (e.nativeEvent.action === 'marker-press') return;
          onSelecionarPonto?.({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude });
          onToqueMapa?.();
        }}
        mapPadding={margens ? { ...margens, left: 0, right: 0 } : undefined}
        scrollEnabled={interativo}
        zoomEnabled={interativo}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        showsUserLocation={mostrarUsuario}
        showsMyLocationButton={false}
        showsPointsOfInterests={false}
      >
        {pins.map((pin) => <PinGoogle key={pin.id} pin={pin} foto={fotos[pin.id]?.mini} selecionado={pin.id === selecionado} destaque={destaqueVigente(destaques, pin.id)} animar={animarCoroa} redesenhar={redesenhar} onPin={onPin} />)}
      </MapaGoogle>
      {creditoOsm ? credito : null}
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      <Map
        style={StyleSheet.absoluteFill}
        key={estilo}
        mapStyle={ESTILOS_MAPA[estilo]}
        onDidFailLoadingMap={() => setEstilo((atual) => Math.min(atual + 1, ESTILOS_MAPA.length - 1))}
        logo={false}
        attribution={false}
        compass={false}
        dragPan={interativo}
        touchZoom={interativo}
        doubleTapZoom={interativo}
        doubleTapHoldZoom={interativo}
        touchRotate={false}
        touchPitch={false}
        onPress={(e) => {
          const [lng, lat] = e.nativeEvent.lngLat;
          onSelecionarPonto?.({ lat, lng });
          onToqueMapa?.();
        }}
      >
        <Camera ref={camera} initialViewState={{ center: [centro.lng, centro.lat], zoom }} />
        {pins.map((pin) => (
          <Marker key={pin.id} id={pin.id} lngLat={[pin.lng, pin.lat]} anchor={pin.marca ? 'center' : 'bottom'} onPress={() => onPin?.(pin.id)}>
            {pin.marca ? <PinOcorrencia marca={pin.marca} /> : pin.evento ? <PinEvento /> : <PinLugar categoria={pin.categoria} foto={fotos[pin.id]?.mini} outras={pin.outras_categorias} selecionado={pin.id === selecionado} destaquePago={destaqueVigente(destaques, pin.id)} animarCoroa={animarCoroa} />}
          </Marker>
        ))}
        {/* O MapLibre empilha na ordem em que os marcadores entram: a chave
            muda com os pins para o ponto azul entrar de novo, por cima. */}
        {usuario && !MAPA_GOOGLE ? (
          <Marker key={`usuario-${assinaturaPins}`} id="usuario" lngLat={[usuario.lng, usuario.lat]} anchor="center">
            <PontoUsuario />
          </Marker>
        ) : null}
      </Map>
      {credito}
    </View>
  );
}

function PinGoogle({ pin, foto, selecionado, destaque, animar, redesenhar, onPin }: { pin: PinMapa; foto?: string; selecionado: boolean; destaque: boolean; animar: boolean; redesenhar: boolean; onPin?: (id: string) => void }) {
  const marcador = useRef<ComponentRef<typeof import('react-native-maps').Marker>>(null);
  useEffect(() => {
    if (Platform.OS !== 'android' || !destaque || !animar || pin.evento) return;
    // Google Android usa snapshots: redraw explícito evita congelar a animação nativa.
    // Somente pins patrocinados ativos, 10 quadros/s; sem renderizações React por quadro.
    const intervalo = setInterval(() => marcador.current?.redraw(), 100);
    return () => clearInterval(intervalo);
  }, [destaque, animar, pin.evento]);
  if (!Google) return null;
  const Marcador = Google.Marker;
  return <Marcador ref={marcador} identifier={pin.id} coordinate={{ latitude: pin.lat, longitude: pin.lng }} anchor={{ x: 0.5, y: pin.marca ? 0.5 : 1 }}
    onPress={() => onPin?.(pin.id)} tracksViewChanges={redesenhar || selecionado || (Platform.OS === 'ios' && destaque && animar)} zIndex={selecionado ? 4 : destaque ? 3 : 1}>
    {pin.marca ? <PinOcorrencia marca={pin.marca} /> : pin.evento ? <PinEvento /> : <PinLugar categoria={pin.categoria} foto={foto} outras={pin.outras_categorias} selecionado={selecionado} destaquePago={destaque} animarCoroa={animar} />}
  </Marcador>;
}

const estilos = StyleSheet.create({
  credito: {
    position: 'absolute',
    paddingHorizontal: 2,
  },
  creditoPadrao: { right: 6, bottom: 4 },
  creditoTexto: {
    fontSize: 12,
    color: 'rgba(14,23,38,0.55)',
    // Leve contorno claro para ler sobre ruas e parques sem precisar de caixa.
    textShadowColor: 'rgba(255,255,255,0.9)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 2,
  },
});
