import { StyleSheet, View } from 'react-native';
import { colors } from '../theme/colors';
import { enquadrar } from './enquadrar';
import { MapaLugares } from './MapaLugares';
import type { MarcaMapa } from './PinOcorrencia';

export type PontoMiniMapa = { id: string; lat: number; lng: number; marca: MarcaMapa };

/** Mapa parado dentro da tela, com os pontos enquadrados. O toque num pin chama `onPonto`. */
export function MiniMapa({ pontos, altura = 200, onPonto }: { pontos: PontoMiniMapa[]; altura?: number; onPonto?: (id: string) => void }) {
  if (!pontos.length) return null;
  const { centro, zoom } = enquadrar(pontos);
  return (
    <View style={[estilos.caixa, { height: altura }]}>
      {/* A câmera só lê o centro ao montar: a chave refaz o mapa quando chega um ponto novo. */}
      <MapaLugares
        key={pontos.map((p) => `${p.id}:${p.lat}:${p.lng}`).join('|')}
        centro={centro}
        zoom={zoom}
        interativo={false}
        pins={pontos.map((p) => ({ ...p, categoria: 'parque' as const }))}
        onPin={onPonto}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { borderRadius: 24, overflow: 'hidden', backgroundColor: colors.primarySurface },
});
