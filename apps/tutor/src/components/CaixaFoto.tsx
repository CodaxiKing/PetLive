import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { fontFamily } from '../theme/typography';
import { Tocavel } from './Animacoes';
import { Icone, type NomeIcone } from './Icone';

/**
 * Espaço para uma foto (canvas "telas do app"): caixa tracejada com câmera,
 * título e uma linha de apoio; com a foto escolhida, mostra a foto.
 */
export function CaixaFoto({
  titulo,
  sub = 'Opcional',
  uri,
  icone = 'camera',
  altura = 118,
  alturaFoto = 200,
  carregando,
  desabilitado,
  onPress,
  onErro,
}: {
  titulo: string;
  sub?: string | null;
  uri?: string | null;
  icone?: NomeIcone;
  altura?: number;
  alturaFoto?: number;
  carregando?: boolean;
  desabilitado?: boolean;
  onPress: () => void;
  onErro?: () => void;
}) {
  return (
    <Tocavel
      accessibilityRole="button"
      accessibilityLabel={uri ? `${titulo}. Trocar a foto` : sub ? `${titulo}. ${sub}` : titulo}
      accessibilityState={{ disabled: Boolean(desabilitado || carregando), busy: Boolean(carregando) }}
      disabled={Boolean(desabilitado || carregando)}
      onPress={onPress}
      escala={0.98}
      style={[estilos.caixa, { height: uri ? alturaFoto : altura }, uri ? estilos.comFoto : null, desabilitado && { opacity: 0.6 }]}
    >
      {uri ? <Image source={{ uri }} style={estilos.foto} accessibilityLabel={titulo} onError={onErro} /> : null}
      {carregando ? (
        <ActivityIndicator color={colors.primaryDeep} />
      ) : uri ? (
        <View style={estilos.trocar}>
          <Icone nome="camera" size={18} cor={colors.white} espessura={2.2} />
          <Text style={estilos.trocarTexto}>Trocar</Text>
        </View>
      ) : (
        <>
          <Icone nome={icone} size={26} cor={colors.primaryDeep} espessura={2.2} />
          <Text style={estilos.titulo}>{titulo}</Text>
          {sub ? <Text style={estilos.sub}>{sub}</Text> : null}
        </>
      )}
    </Tocavel>
  );
}

const estilos = StyleSheet.create({
  caixa: {
    borderRadius: 20,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#3B8DBD',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  comFoto: { borderWidth: 0, borderRadius: 24, backgroundColor: colors.primarySurface },
  foto: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  trocar: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.black,
  },
  trocarTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.white },
  titulo: { fontFamily: fontFamily.bold, fontSize: 16, lineHeight: 22, color: colors.black, textAlign: 'center' },
  sub: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted, textAlign: 'center' },
});
