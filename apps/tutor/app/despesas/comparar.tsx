import { shadow } from '../../src/theme/tokens'
import { PILULA, Destaque, Linha, Lista, SecaoRotulo, TextoFim } from '../../src/components/Design'
import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../src/auth/AuthProvider'
import { Tocavel } from '../../src/components/Animacoes'
import { BotaoPrimario } from '../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { compararPeriodos, MESES_PARA_COMPARAR, PERIODOS, rotuloPeriodo, textoComparacao } from '../../src/despesas/comparacao'
import { carregarDespesas, reais, type Despesa } from '../../src/despesas/despesas'
import { somarMes } from '../../src/despesas/recorrentes'
import { usePlano } from '../../src/lib/plano'
import { usePets } from '../../src/pets/PetsProvider'
import { isoLocal } from '../../src/saude/diarioRegras'
import { colors } from '../../src/theme/colors'
import { fontFamily } from '../../src/theme/typography'

/** Com sinal: "+R$ 12,00" ou "-R$ 12,00". */
function comSinal(centavos: number): string {
  return centavos === 0 ? reais(0) : `${centavos > 0 ? '+' : '-'}${reais(Math.abs(centavos))}`
}

/**
 * Comparar períodos: os últimos 1, 3 ou 6 meses contra o período anterior de
 * mesmo tamanho, no total e por categoria. No plano grátis o histórico visível
 * é de 3 meses, então só a comparação de 1 mês fica disponível.
 */
export default function TelaComparar() {
  const { user } = useAuth()
  return user ? <Comparar key={user.id} /> : null
}

function Comparar() {
  const { pet } = useLocalSearchParams<{ pet?: string }>()
  const { pets } = usePets()
  const plano = usePlano()
  const [mesAtual] = useState(() => isoLocal(new Date()).slice(0, 7))
  const [filtro, setFiltro] = useState<string | null>(typeof pet === 'string' && pets.some((p) => p.id === pet) ? pet : null)
  const [meses, setMeses] = useState(1)
  const [despesas, setDespesas] = useState<Despesa[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)

  useFocusEffect(
    useCallback(() => {
      let atual = true
      carregarDespesas(`${somarMes(mesAtual, -(MESES_PARA_COMPARAR - 1))}-01`).then(
        (dados) => { if (atual) { setDespesas(dados); setErro(null) } },
        () => { if (atual) setErro('Não foi possível carregar suas despesas. Verifique a conexão e tente novamente.') },
      )
      return () => { atual = false }
    // A tentativa força uma nova consulta após falha de conexão.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mesAtual, tentativa]),
  )

  const escolhido = plano === 'gratis' ? 1 : meses
  const c = useMemo(() => compararPeriodos(despesas ?? [], mesAtual, escolhido, filtro), [despesas, mesAtual, escolhido, filtro])
  const maior = Math.max(c.totalAtual, c.totalAnterior, 1)

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="grafico" subtitulo="Despesas" titulo="Comparar períodos" />
      {erro ? (
        <View style={estilos.conteudo}>
          <Text accessibilityRole="alert" style={estilos.nota}>{erro}</Text>
          <BotaoPrimario titulo="Tentar de novo" onPress={() => { setErro(null); setDespesas(null); setTentativa((n) => n + 1) }} />
        </View>
      ) : despesas === null ? (
        <ActivityIndicator color={colors.primaryDeep} style={estilos.carregando} />
      ) : (
        <ScrollView style={estilos.flex} contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
          {pets.length > 1 ? (
            <View style={estilos.chips}>
              {[null, ...pets.map((p) => p.id)].map((id) => (
                <Tocavel key={id ?? 'todos'} accessibilityRole="radio" accessibilityState={{ selected: filtro === id }} onPress={() => setFiltro(id)} style={[estilos.chip, filtro === id && estilos.chipAtivo]}>
                  <Text style={[estilos.chipTexto, filtro === id && estilos.chipTextoAtivo]}>{id ? (pets.find((p) => p.id === id)?.nome ?? 'Pet') : 'Todos'}</Text>
                </Tocavel>
              ))}
            </View>
          ) : null}

          <View style={estilos.chips}>
            {PERIODOS.map((p) => {
              const travado = plano === 'gratis' && p.meses > 1
              return (
                <Tocavel
                  key={p.meses}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: escolhido === p.meses, disabled: travado }}
                  accessibilityLabel={travado ? `${p.rotulo}, disponível no Premium` : p.rotulo}
                  disabled={travado}
                  onPress={() => setMeses(p.meses)}
                  style={[estilos.chip, escolhido === p.meses && estilos.chipAtivo, travado && estilos.chipTravado]}
                >
                  <Text style={[estilos.chipTexto, escolhido === p.meses && estilos.chipTextoAtivo, travado && estilos.chipTextoTravado]}>{p.rotulo}</Text>
                </Tocavel>
              )
            })}
          </View>
          {plano === 'gratis' ? <Text style={estilos.nota}>No plano grátis dá para comparar o mês atual com o anterior. Períodos maiores ficam no Premium.</Text> : null}

          <Destaque rotulo={rotuloPeriodo(c.atual)} valor={reais(c.totalAtual)} sub={textoComparacao(c)} />

          <View style={estilos.barras} accessible accessibilityLabel={`${rotuloPeriodo(c.atual)}: ${reais(c.totalAtual)}. ${rotuloPeriodo(c.anterior)}: ${reais(c.totalAnterior)}.`}>
            {[
              { rotulo: rotuloPeriodo(c.atual), valor: c.totalAtual, atual: true },
              { rotulo: rotuloPeriodo(c.anterior), valor: c.totalAnterior, atual: false },
            ].map((l) => (
              <View key={l.rotulo} style={estilos.linhaBarra}>
                <View style={estilos.cabecalhoBarra}>
                  <Text style={estilos.barraRotulo}>{l.rotulo}</Text>
                  <Text style={estilos.barraValor}>{reais(l.valor)}</Text>
                </View>
                <View style={estilos.trilho}>
                  <View style={[estilos.barra, l.atual && estilos.barraAtual, { width: `${l.valor ? Math.max((l.valor / maior) * 100, 3) : 0}%` }]} />
                </View>
              </View>
            ))}
          </View>

          {c.categorias.length > 0 ? (
            <>
              <SecaoRotulo texto="Por categoria" />
              <Lista>
                {c.categorias.map((l) => (
                  <Linha
                    key={l.categoria}
                    titulo={l.rotulo}
                    sub={`${reais(l.atual)} agora · ${reais(l.anterior)} antes`}
                    esquerda={<View style={[estilos.bolinha, { backgroundColor: l.cor }]} />}
                    direita={<TextoFim texto={comSinal(l.diferenca)} />}
                  />
                ))}
              </Lista>

            </>
          ) : null}
          <Text style={estilos.nota}>
            O mês atual ainda está em andamento, então a comparação pode mudar até ele fechar. Valores registrados por você.
          </Text>
        </ScrollView>
      )}
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  carregando: { marginTop: 40 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 32, gap: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: PILULA.base,
  chipAtivo: PILULA.ativa,
  chipTravado: { backgroundColor: '#EEF1F5' },
  chipTexto: PILULA.texto,
  chipTextoAtivo: PILULA.textoAtivo,
  chipTextoTravado: { color: '#7A8494' },
  barras: { gap: 14, backgroundColor: colors.surface, borderRadius: 24, padding: 16, ...shadow.card },
  linhaBarra: { gap: 6 },
  cabecalhoBarra: { flexDirection: 'row', justifyContent: 'space-between' },
  barraRotulo: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.textMuted },
  barraValor: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  trilho: { height: 16, borderRadius: 8, backgroundColor: colors.background, overflow: 'hidden' },
  barra: { height: 16, borderRadius: 8, backgroundColor: colors.primary },
  barraAtual: { backgroundColor: colors.primaryDeep },
  bolinha: { width: 16, height: 16, borderRadius: 8 },
  nota: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: '#566070' },
})
