import { router } from 'expo-router';
import { type BottomTabBarProps } from 'expo-router/js-tabs';
import { type ComponentType } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { IconProps } from 'phosphor-react-native';
import { Bell } from 'phosphor-react-native/src/icons/Bell';
import { House } from 'phosphor-react-native/src/icons/House';
import { MapTrifold } from 'phosphor-react-native/src/icons/MapTrifold';
import { PawPrint } from 'phosphor-react-native/src/icons/PawPrint';
import { Storefront } from 'phosphor-react-native/src/icons/Storefront';
import { colors } from '../theme/colors';
import { fontFamily } from '../theme/typography';

type Ícone = 'inicio' | 'pets' | 'mapa' | 'lojas' | 'avisos';

/** Ícones das abas (Phosphor), como na versão 2 do protótipo. */
const ÍCONES: Record<Ícone, ComponentType<IconProps>> = {
  inicio: House,
  pets: PawPrint,
  mapa: MapTrifold,
  lojas: Storefront,
  avisos: Bell,
};

const RÓTULOS: Record<string, string> = {
  inicio: 'Início',
  pets: 'Pets',
  mapa: 'Mapa',
  lojas: 'Lojas',
  avisos: 'Avisos',
};

/**
 * Barra de abas do redesenho (canvas TabBar): branca, de ponta a ponta, com
 * ícone e nome em cada aba e o SOS vermelho saltado no meio. O SOS não é uma
 * aba: abre a tela de emergência por cima.
 *
 * Segue o contrato do Expo Router 58: `emitter.emit` antes de navegar e
 * `navigateToTab` com a *chave* da rota (não o nome).
 */
export function MenuInferior({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const meio = Math.ceil(state.routes.length / 2);

  return (
    <View style={[estilos.barra, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]} role="tablist">
      {state.routes.map((rota, indice) => {
        const focada = indice === state.index;
        const opcoes = descriptors[rota.key]?.options;

        function aoPressionar() {
          const evento = emitter.emit({ type: 'tabPress', target: rota.key, canPreventDefault: true });
          if (!focada && !evento.defaultPrevented) {
            navigateToTab(rota.key);
          }
        }

        function aoPressionarLongo() {
          emitter.emit({ type: 'tabLongPress', target: rota.key });
        }

        const rotulo =
          (typeof opcoes?.tabBarLabel === 'string' && opcoes.tabBarLabel) ||
          opcoes?.title ||
          RÓTULOS[rota.name] ||
          rota.name;
        const Desenho = ÍCONES[rota.name as Ícone] ?? House;
        const cor = focada ? colors.black : colors.textMuted;

        const aba = (
          <Pressable
            key={rota.key}
            role="tab"
            accessibilityLabel={rotulo}
            accessibilityState={{ selected: focada }}
            onPress={aoPressionar}
            onLongPress={aoPressionarLongo}
            style={({ pressed }) => [estilos.item, pressed && { opacity: 0.6 }]}
          >
            <Desenho size={24} color={cor} weight={focada ? 'fill' : 'regular'} />
            <Text style={[estilos.rotulo, { color: cor }, focada && estilos.rotuloAtivo]} numberOfLines={1}>
              {rotulo}
            </Text>
          </Pressable>
        );
        if (indice !== meio - 1) return aba;
        return [
          aba,
          <Pressable
            key="sos"
            accessibilityRole="button"
            accessibilityLabel="SOS, emergência"
            onPress={() => router.push('/sos')}
            style={({ pressed }) => [estilos.sos, pressed && { opacity: 0.85 }]}
          >
            <Text style={estilos.sosTexto}>SOS</Text>
          </Pressable>,
        ];
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingHorizontal: 12,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  item: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  rotulo: { fontFamily: fontFamily.semiBold, fontSize: 13 },
  rotuloAtivo: { fontFamily: fontFamily.extraBold },
  sos: {
    width: 64,
    height: 64,
    marginTop: -30,
    marginHorizontal: 4,
    borderRadius: 32,
    backgroundColor: colors.emergency,
    borderWidth: 4,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.emergency,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  sosTexto: {
    fontFamily: fontFamily.extraBold,
    fontSize: 14,
    letterSpacing: 0.3,
    color: colors.white,
  },
});
