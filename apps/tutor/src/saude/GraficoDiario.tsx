import { StyleSheet, Text, View } from 'react-native'
import { colors } from '../theme/colors'
import { fontFamily } from '../theme/typography'
import { diaMes, resumoSerie, type PontoSerie, type Tom } from './diarioRegras'

const ALTURA = 56
const DIAS_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

export const COR_TOM: Record<Tom, string> = {
  bom: colors.successText,
  neutro: colors.primaryDeep,
  atencao: colors.orange,
}

function inicialDoDia(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number)
  return DIAS_SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]
}

/** Frase do gráfico para o leitor de tela: só os dias com registro. */
function descricao(rotulo: string, serie: PontoSerie[]): string {
  const dias = serie.filter((p) => p.rotulo != null).map((p) => `${diaMes(p.data)}: ${p.rotulo}`)
  return dias.length ? `${rotulo}. ${dias.join(', ')}.` : `${rotulo}. Sem registros no período.`
}

/**
 * Um indicador do diário no período: uma barra por dia, com a altura da
 * opção marcada e a cor do tom. Dia sem registro vira um traço na base.
 * A cor nunca é a única pista: a legenda conta os dias fora do habitual.
 */
export function GraficoDiario({ rotulo, serie }: { rotulo: string; serie: PontoSerie[] }) {
  const resumo = resumoSerie(serie)
  const semana = serie.length <= 7
  return (
    <View style={estilos.card} accessible accessibilityRole="image" accessibilityLabel={descricao(rotulo, serie)}>
      <View style={estilos.topo}>
        <Text style={estilos.rotulo}>{rotulo}</Text>
        <Text style={[estilos.resumo, resumo.foraDoHabitual > 0 && estilos.resumoAtencao]} numberOfLines={1}>
          {resumo.texto}
        </Text>
      </View>
      <View style={[estilos.barras, { gap: semana ? 8 : 2 }]}>
        {serie.map((p) => (
          <View key={p.data} style={estilos.coluna}>
            {p.nivel == null || p.tom == null ? (
              <View style={estilos.traco} />
            ) : (
              <View style={[estilos.barra, { height: Math.max(6, Math.round(p.nivel * ALTURA)), backgroundColor: COR_TOM[p.tom] }]} />
            )}
          </View>
        ))}
      </View>
      {semana ? (
        <View style={[estilos.eixo, { gap: 8 }]}>
          {serie.map((p) => (
            <Text key={p.data} style={estilos.eixoDia}>
              {inicialDoDia(p.data)}
            </Text>
          ))}
        </View>
      ) : (
        <View style={estilos.eixoPontas}>
          <Text style={estilos.eixoData}>{diaMes(serie[0].data)}</Text>
          <Text style={estilos.eixoData}>{diaMes(serie[serie.length - 1].data)}</Text>
        </View>
      )}
    </View>
  )
}

/** Legenda das cores, uma vez no topo da lista de gráficos. */
export function LegendaDiario() {
  const itens: { tom: Tom; texto: string }[] = [
    { tom: 'bom', texto: 'Habitual' },
    { tom: 'neutro', texto: 'Neutro' },
    { tom: 'atencao', texto: 'Fora do habitual' },
  ]
  return (
    <View style={estilos.legenda}>
      {itens.map((i) => (
        <View key={i.tom} style={estilos.legendaItem}>
          <View style={[estilos.legendaCor, { backgroundColor: COR_TOM[i.tom] }]} />
          <Text style={estilos.legendaTexto}>{i.texto}</Text>
        </View>
      ))}
    </View>
  )
}

const estilos = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18, gap: 10 },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  rotulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  resumo: { flexShrink: 1, fontFamily: fontFamily.medium, fontSize: 13, color: colors.textMuted },
  resumoAtencao: { color: colors.warningText },
  barras: { height: ALTURA, flexDirection: 'row', alignItems: 'flex-end' },
  coluna: { flex: 1, height: ALTURA, justifyContent: 'flex-end' },
  barra: { borderRadius: 4 },
  traco: { height: 3, borderRadius: 2, backgroundColor: colors.border },
  eixo: { flexDirection: 'row' },
  eixoDia: { flex: 1, textAlign: 'center', fontFamily: fontFamily.medium, fontSize: 13, color: colors.textMuted },
  eixoPontas: { flexDirection: 'row', justifyContent: 'space-between' },
  eixoData: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.textMuted },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 4 },
  legendaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendaCor: { width: 10, height: 10, borderRadius: 3 },
  legendaTexto: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.textMuted },
})
