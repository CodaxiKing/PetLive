import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { shadow } from '../theme/tokens';
import { fontFamily } from '../theme/typography';
import type { Nivel, Resumo } from './clima';

const COR: Record<Nivel, string> = { bom: '#2E8B57', atencao: '#E0A21A', evite: colors.emergency, extremo: '#8E1F14' };
const NOME: Record<Nivel, string> = { bom: 'Bom', atencao: 'Atenção', evite: 'Evite', extremo: 'Perigo' };
const ALTURA = 96;

/** Até 8 colunas: com o dia inteiro, uma hora sim, outra não. */
export function horasDoGrafico(horas: Resumo['horas']): Resumo['horas'] {
  if (horas.length <= 8) return horas;
  const passo = Math.ceil(horas.length / 8);
  return horas.filter((_, i) => i % passo === 0);
}

/** Temperatura ao longo do dia, com a cor do risco para o pet. */
export function GraficoHoras({ resumo }: { resumo: Resumo }) {
  const horas = horasDoGrafico(resumo.horas);
  const min = Math.min(...horas.map((h) => h.t));
  const faixa = Math.max(6, Math.max(...horas.map((h) => h.t)) - min);
  const niveis = (['bom', 'atencao', 'evite', 'extremo'] as const).filter((n) => horas.some((h) => h.nivel === n));
  return (
    <View
      style={estilos.cartao}
      accessible
      accessibilityLabel={`Temperatura ${resumo.dia === 'amanha' ? 'amanhã' : 'hoje'}: ${horas.map((h) => `${h.hora} horas, ${h.t} graus, ${NOME[h.nivel]}`).join('; ')}`}
    >
      <Text style={estilos.titulo}>{resumo.dia === 'amanha' ? 'Temperatura amanhã' : 'Temperatura ao longo do dia'}</Text>
      <View style={estilos.barras}>
        {horas.map((h) => (
          <View key={h.hora} style={estilos.coluna}>
            <Text style={estilos.grau}>{h.t}°</Text>
            <View style={[estilos.barra, { height: 22 + ((h.t - min) / faixa) * (ALTURA - 22), backgroundColor: COR[h.nivel] }]} />
            <Text style={estilos.hora}>{h.hora}h</Text>
          </View>
        ))}
      </View>
      <View style={estilos.legenda}>
        {niveis.map((n) => (
          <View key={n} style={estilos.item}>
            <View style={[estilos.ponto, { backgroundColor: COR[n] }]} />
            <Text style={estilos.hora}>{NOME[n]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 12, ...shadow.card },
  titulo: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 20, color: colors.black },
  barras: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  coluna: { flex: 1, alignItems: 'center', gap: 4 },
  grau: { fontFamily: fontFamily.bold, fontSize: 13, lineHeight: 18, color: colors.black },
  barra: { width: '100%', maxWidth: 40, borderRadius: 8 },
  hora: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ponto: { width: 10, height: 10, borderRadius: 3 },
});
