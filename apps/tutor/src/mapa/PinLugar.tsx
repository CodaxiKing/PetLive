import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { GlifoLugar } from './GlifoLugar';
import { ImagemLugar } from './ImagemLugar';
import { COR_CATEGORIA, type CategoriaLugar } from './lugares';
import { CoroaDestaque } from './CoroaDestaque';

type Props = {
  categoria: CategoriaLugar;
  /** Foto aprovada do lugar, em tamanho pequeno. */
  foto?: string | null;
  /** Outros ramos do mesmo comércio (ex.: petshop que também faz banho e tosa). */
  outras?: CategoriaLugar[];
  /** Pin maior com anel azul quando é o lugar selecionado (protótipo Mapa). */
  selecionado?: boolean;
  destaquePago?: boolean;
  animarCoroa?: boolean;
};

/**
 * Pin do mapa (protótipo Mapa): círculo branco com sombra, a foto (ou o
 * desenho) do lugar dentro e a pontinha embaixo, que marca o ponto (âncora "bottom").
 * Comércio com mais de um ramo ganha um selinho com o ícone do outro ramo
 * (ou "+2", "+3"...), em vez de um pin para cada ramo no mesmo lugar.
 */
export function PinLugar({ categoria, foto, outras, selecionado = false, destaquePago = false, animarCoroa = false }: Props) {
  const tamanho = selecionado ? 64 : 49;
  const extras = (outras ?? []).filter((c) => c !== categoria);
  const selo = selecionado ? 24 : 20;
  const borda = selecionado ? 5 : 3.5;
  const miolo = tamanho - borda * 2;
  return (
    <View style={estilos.pin}>
      {destaquePago ? <CoroaDestaque animar={animarCoroa} /> : null}
      <View
        style={[
          estilos.circulo,
          {
            width: tamanho,
            height: tamanho,
            borderRadius: tamanho / 2,
            padding: borda,
            backgroundColor: selecionado ? colors.primary : colors.white,
          },
        ]}
      >
        <View style={{ width: miolo, height: miolo, borderRadius: miolo / 2, overflow: 'hidden' }}>
          <ImagemLugar categoria={categoria} tamanho={miolo} foto={foto} />
        </View>
        {extras.length > 0 ? (
          <View
            style={[
              estilos.selo,
              { width: selo, height: selo, borderRadius: selo / 2, backgroundColor: extras.length === 1 ? COR_CATEGORIA[extras[0]] : colors.black },
            ]}
          >
            {extras.length === 1 ? (
              <GlifoLugar categoria={extras[0]} tamanho={selo * 0.62} />
            ) : (
              <Text style={[estilos.seloTexto, { fontSize: selo * 0.45 }]} allowFontScaling={false}>
                +{extras.length}
              </Text>
            )}
          </View>
        ) : null}
      </View>
      <View style={[estilos.ponta, { borderTopColor: selecionado ? colors.primary : colors.white }]} />
    </View>
  );
}

const estilos = StyleSheet.create({
  pin: { alignItems: 'center' },
  circulo: {
    shadowColor: '#111111',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  selo: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
  },
  seloTexto: { color: colors.white, fontWeight: '700' },
  ponta: {
    marginTop: -2,
    width: 0,
    height: 0,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
});
