import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { ehCategoria } from './categorias';
import { FILTROS, type Filtro } from './filtros';
import type { CategoriaLugar } from './lugares';
import { Icone } from '../components/Icone';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/tokens';
import { fontFamily, typography } from '../theme/typography';

type Props = { categoria: Filtro; plurais: Record<CategoriaLugar, string>; onEscolher: (filtro: Filtro) => void };

/** Faixa de filtros do mapa: os serviços mais usados primeiro e o SOS no fim. */
export function FiltrosMapa({ categoria, plurais, onEscolher }: Props) {
  return (
    <ScrollView
      horizontal
      bounces={false}
      contentInsetAdjustmentBehavior="never"
      showsHorizontalScrollIndicator={false}
      style={estilos.filtrosRolagem}
      contentContainerStyle={estilos.filtros}
    >
      {FILTROS.map((opcao) => {
        const ativo = categoria === opcao.valor;
        return (
          <Pressable
            key={opcao.valor}
            onPress={() => onEscolher(opcao.valor)}
            accessibilityRole="button"
            accessibilityState={{ selected: ativo }}
            style={[estilos.pilula, ativo && estilos.pilulaAtiva]}
          >
            {ativo ? <Icone nome="check" size={15} cor={colors.white} /> : null}
            <Text style={[estilos.pilulaTexto, ativo && estilos.pilulaTextoAtiva]}>
              {ehCategoria(opcao.valor) ? plurais[opcao.valor] : opcao.rotulo}
            </Text>
          </Pressable>
        );
      })}
      <Pressable
        onPress={() => onEscolher('pet_friendly')}
        accessibilityRole="button"
        accessibilityState={{ selected: categoria === 'pet_friendly' }}
        style={[estilos.pilula, categoria === 'pet_friendly' && estilos.pilulaAtiva]}
      >
        <Text style={[estilos.pilulaTexto, categoria === 'pet_friendly' && estilos.pilulaTextoAtiva]}>
          Pet friendly
        </Text>
      </Pressable>
      {/* SOS no fim dos filtros, em vermelho cheio (protótipo Mapa, BUSINESS 5.17). */}
      <Pressable
        onPress={() => router.push('/sos')}
        accessibilityRole="button"
        accessibilityLabel="SOS: emergência"
        style={[estilos.pilula, estilos.pilulaSos]}
      >
        <Text style={[estilos.pilulaTexto, estilos.pilulaTextoSos]}>SOS</Text>
      </Pressable>
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  filtrosRolagem: {
    height: 52,
    maxHeight: 52,
    flexGrow: 0,
    flexShrink: 0,
    marginHorizontal: -20,
  },
  filtros: {
    gap: spacing.sm,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  pilula: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  pilulaSos: {
    backgroundColor: colors.emergency,
  },
  pilulaTextoSos: {
    color: colors.white,
    fontFamily: fontFamily.bold,
  },
  pilulaAtiva: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  pilulaTexto: {
    ...typography.captionMedium,
    color: colors.text,
  },
  pilulaTextoAtiva: {
    color: colors.white,
  },
});
