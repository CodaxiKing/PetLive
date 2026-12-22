import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { shadow } from '../theme/tokens';
import { fontFamily } from '../theme/typography';

const ALTURA = 96;

export type Barra = { id: string; valor: number; texto: string; rotulo: string };

/** Barras do canvas: valor em cima, data embaixo e a mais recente em azul-escuro. */
export function GraficoBarras({ titulo, itens }: { titulo: string; itens: Barra[] }) {
  const maior = Math.max(...itens.map((i) => i.valor), 0);
  return (
    <View
      style={estilos.cartao}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${titulo}: ${itens.map((i) => `${i.rotulo}, ${i.texto}`).join('; ')}`}
    >
      <Text style={estilos.titulo}>{titulo}</Text>
      <View style={estilos.linha}>
        {itens.map((item, i) => (
          <View key={item.id} style={estilos.coluna}>
            <Text style={estilos.valor} numberOfLines={1}>{item.texto}</Text>
            <View
              style={[
                estilos.barra,
                { height: maior > 0 ? Math.max(4, Math.round((item.valor / maior) * ALTURA)) : 4 },
                i === itens.length - 1 && estilos.barraAtual,
              ]}
            />
            <Text style={estilos.rotulo} numberOfLines={1}>{item.rotulo}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 12, ...shadow.card },
  titulo: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 21, color: colors.black },
  linha: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  coluna: { flex: 1, minWidth: 0, maxWidth: 96, alignItems: 'center', gap: 5 },
  valor: { fontFamily: fontFamily.bold, fontSize: 12, lineHeight: 16, color: colors.black },
  barra: { width: '100%', borderRadius: 8, backgroundColor: colors.primary },
  barraAtual: { backgroundColor: colors.primaryDeep },
  rotulo: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 16, color: colors.textMuted },
});
