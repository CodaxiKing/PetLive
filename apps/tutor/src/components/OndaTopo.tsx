import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../theme/colors';

/**
 * Cores do topo das telas, sempre com significado: azul no dia a dia,
 * vermelho na emergência e no pet perdido, lilás no Premium e no memorial,
 * verde em algo concluído.
 */
export const TEMAS_TOPO = {
  azul: { fundo: colors.hero, onda: colors.primarySurface, disco: '#BFE6FC', titulo: colors.black, apoio: colors.primaryDeep, icone: colors.primaryDeep },
  sos: { fundo: colors.emergency, onda: '#F3CFCA', disco: colors.white, titulo: colors.white, apoio: colors.white, icone: colors.emergency },
  roxo: { fundo: '#D9C8F5', onda: colors.premiumSurface, disco: '#E8DDFA', titulo: colors.black, apoio: colors.premiumText, icone: colors.premiumText },
  ok: { fundo: '#B5E3C6', onda: colors.successSurface, disco: '#CDEEDA', titulo: colors.black, apoio: colors.successText, icone: colors.successText },
} as const;

export type TemaTopo = keyof typeof TEMAS_TOPO;

/** Altura das ondas na base do topo; quem usa reserva este espaço no fim. */
export const ALTURA_ONDA = 50;

/**
 * Fundo do topo: cor lisa e duas ondas na base, como as do logo, que se
 * fundem com o fundo da tela. Preenche o pai, que deve cortar a sobra
 * (overflow hidden).
 */
export function OndaTopo({ tema = 'azul' }: { tema?: TemaTopo }) {
  const [largura, setLargura] = useState(0);
  const cores = TEMAS_TOPO[tema];

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: cores.fundo }]}
      onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
    >
      {largura > 0 ? (
        // Um pixel abaixo da base: sem isso o Android deixava um fio da cor do topo.
        <Svg
          width={largura}
          height={ALTURA_ONDA}
          viewBox={`0 0 390 ${ALTURA_ONDA}`}
          preserveAspectRatio="none"
          style={estilos.ondas}
          aria-hidden
        >
          <Path d="M0 18C60 0 120 4 190 20s140 14 200-6v36H0z" fill={cores.onda} />
          <Path d="M0 36c70-18 130-9 200 2s130 8 190-9v21H0z" fill={colors.background} />
        </Svg>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  ondas: { position: 'absolute', left: 0, bottom: -1 },
});
