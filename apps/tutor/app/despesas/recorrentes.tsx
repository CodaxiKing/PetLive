import { useCallback, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../src/auth/AuthProvider'
import { Tocavel } from '../../src/components/Animacoes'
import { BotaoPrimario } from '../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { Icone } from '../../src/components/Icone'
import { CATEGORIAS, reais, ROTULO_CATEGORIA } from '../../src/despesas/despesas'
import {
  mediaMensal,
  MESES_DE_PREVISAO,
  ordenarRecorrentes,
  preverMeses,
  ROTULO_INTERVALO,
  situacaoRecorrente,
  textoVencimento,
  type Recorrente,
} from '../../src/despesas/recorrentes'
import { carregarRecorrentes, lancarRecorrente } from '../../src/despesas/recorrentesDados'
import { mensagemDeErro } from '../../src/lib/cacheOffline'
import { textoDeErro } from '../../src/lib/erros'
import { usePets } from '../../src/pets/PetsProvider'
import { isoLocal } from '../../src/saude/diarioRegras'
import { dataParaExibicao } from '../../src/saude/types'
import { colors } from '../../src/theme/colors'
import { fontFamily } from '../../src/theme/typography'

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

/**
 * Despesas recorrentes: os gastos que se repetem, a previsão dos próximos
 * meses e o botão para lançar a da vez. Nada é lançado sozinho.
 */
export default function TelaRecorrentes() {
  const { user } = useAuth()
  return user ? <Recorrentes key={user.id} /> : null
}

function Recorrentes() {
  const { pet } = useLocalSearchParams<{ pet?: string }>()
  const { pets } = usePets()
  const filtro = typeof pet === 'string' && pets.some((p) => p.id === pet) ? pet : null
  const [hoje] = useState(() => isoLocal(new Date()))
  const [lista, setLista] = useState<Recorrente[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)
  const [lancando, setLancando] = useState<string | null>(null)
  const trava = useRef(false)

  useFocusEffect(
    useCallback(() => {
      let atual = true
      carregarRecorrentes().then(
        (dados) => { if (atual) { setLista(dados); setErro(null) } },
        () => { if (atual) setErro('Não foi possível carregar as despesas recorrentes. Verifique a conexão e tente novamente.') },
      )
      return () => { atual = false }
    // A tentativa força uma nova consulta após falha de conexão.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tentativa]),
  )

  const visiveis = useMemo(
    () => ordenarRecorrentes((lista ?? []).filter((r) => !filtro || r.pet_id === null || r.pet_id === filtro)),
    [lista, filtro],
  )
  const previsao = useMemo(() => preverMeses(visiveis, hoje.slice(0, 7)), [visiveis, hoje])
  const maior = Math.max(...previsao.map((p) => p.total_centavos), 1)
  const totalPrevisto = previsao.reduce((s, p) => s + p.total_centavos, 0)
  const atrasadas = visiveis.filter((r) => situacaoRecorrente(r.proxima_em, hoje) === 'atrasada').length
  const nomePet = (id: string | null) => (id ? (pets.find((p) => p.id === id)?.nome ?? 'Pet') : 'Todos os pets')

  function lancar(r: Recorrente) {
    // Vencida: a despesa entra na data do vencimento. Adiantada: entra hoje.
    const data = r.proxima_em < hoje ? r.proxima_em : hoje
    Alert.alert('Lançar esta despesa?', `${r.descricao}: ${reais(r.valor_centavos)} em ${dataParaExibicao(data)}. O próximo vencimento avança sozinho.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Lançar',
        onPress: async () => {
          if (trava.current) return
          trava.current = true
          setLancando(r.id)
          try {
            const proxima = await lancarRecorrente(r.id, data)
            setLista((atual) => (atual ?? []).map((x) => (x.id === r.id ? { ...x, proxima_em: proxima } : x)))
          } catch (e) {
            Alert.alert('Não deu para lançar', mensagemDeErro(textoDeErro(e)))
          } finally {
            trava.current = false
            setLancando(null)
          }
        },
      },
    ])
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda subtitulo={filtro ? nomePet(filtro) : 'Despesas'} titulo="Recorrentes" altura={200} />
      {erro ? (
        <View style={estilos.conteudo}>
          <Text accessibilityRole="alert" style={estilos.nota}>{erro}</Text>
          <BotaoPrimario titulo="Tentar de novo" onPress={() => { setErro(null); setLista(null); setTentativa((n) => n + 1) }} />
        </View>
      ) : lista === null ? (
        <ActivityIndicator color={colors.primaryDeep} style={estilos.carregando} />
      ) : (
        <ScrollView style={estilos.flex} contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
          {visiveis.length === 0 ? (
            <View style={estilos.vazio}>
              <Text style={estilos.vazioTitulo}>Nenhuma despesa recorrente</Text>
              <Text style={estilos.nota}>
                Cadastre o que se repete, como plano de saúde, ração do mês ou creche, e veja quanto isso deve pesar nos próximos meses.
              </Text>
            </View>
          ) : (
            <>
              <View style={estilos.total}>
                <Text style={estilos.totalRotulo}>Média por mês</Text>
                <Text style={estilos.totalValor}>{reais(mediaMensal(visiveis))}</Text>
                <Text style={estilos.totalApoio}>
                  {reais(totalPrevisto)} previstos nos próximos {MESES_DE_PREVISAO} meses
                </Text>
              </View>

              <Text style={estilos.secao}>Previsão</Text>
              <View style={estilos.previsao}>
                {previsao.map((p) => (
                  <View key={p.mes} style={estilos.linhaMes} accessible accessibilityLabel={`${MESES[Number(p.mes.slice(5)) - 1]} de ${p.mes.slice(0, 4)}: ${reais(p.total_centavos)}`}>
                    <Text style={estilos.mesCurto}>{MESES[Number(p.mes.slice(5)) - 1]}</Text>
                    <View style={estilos.trilho}>
                      <View style={[estilos.barra, { width: `${p.total_centavos ? Math.max((p.total_centavos / maior) * 100, 4) : 0}%` }]} />
                    </View>
                    <Text style={estilos.mesValor}>{reais(p.total_centavos)}</Text>
                  </View>
                ))}
              </View>
              <Text style={estilos.nota}>
                A previsão soma só o que está cadastrado aqui, pelos vencimentos. Gastos avulsos não entram.
              </Text>

              <Text style={estilos.secao}>{atrasadas > 0 ? `Suas recorrentes (${atrasadas} vencida${atrasadas > 1 ? 's' : ''})` : 'Suas recorrentes'}</Text>
              {visiveis.map((r) => {
                const situacao = situacaoRecorrente(r.proxima_em, hoje)
                return (
                  <View key={r.id} style={estilos.item}>
                    <Tocavel
                      accessibilityRole="button"
                      accessibilityLabel={`Editar ${r.descricao}`}
                      onPress={() => router.push({ pathname: '/despesas/recorrente', params: { id: r.id } })}
                      style={estilos.itemCorpo}
                    >
                      <View style={[estilos.itemIcone, { backgroundColor: CATEGORIAS.find((c) => c.valor === r.categoria)?.cor }]}>
                        <Icone nome="relogio" size={18} />
                      </View>
                      <View style={estilos.flex}>
                        <Text style={estilos.itemTitulo} numberOfLines={1}>{r.descricao}</Text>
                        <Text style={estilos.itemSub} numberOfLines={1}>
                          {[ROTULO_CATEGORIA[r.categoria], ROTULO_INTERVALO[r.intervalo_meses], nomePet(r.pet_id)].join(' · ')}
                        </Text>
                        <Text style={[estilos.itemSub, situacao !== 'futura' && estilos.vencida]}>{textoVencimento(r.proxima_em, hoje)}</Text>
                      </View>
                      <Text style={estilos.itemValor}>{reais(r.valor_centavos)}</Text>
                    </Tocavel>
                    <Tocavel
                      accessibilityRole="button"
                      accessibilityLabel={`Lançar ${r.descricao} em Despesas`}
                      disabled={lancando !== null}
                      onPress={() => lancar(r)}
                      style={[estilos.lancar, situacao !== 'futura' && estilos.lancarDestaque]}
                    >
                      {lancando === r.id ? (
                        <ActivityIndicator color={situacao !== 'futura' ? colors.white : colors.black} />
                      ) : (
                        <Text style={[estilos.lancarTexto, situacao !== 'futura' && estilos.lancarTextoDestaque]}>Lançar em Despesas</Text>
                      )}
                    </Tocavel>
                  </View>
                )
              })}
            </>
          )}
          <Text style={estilos.nota}>Só registro: nada é pago, cobrado nem lançado sozinho. A despesa só entra quando você toca em Lançar.</Text>
        </ScrollView>
      )}

      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Adicionar recorrente" icone={<Icone nome="cruz" size={22} espessura={2} />} onPress={() => router.push('/despesas/recorrente')} />
      </View>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  carregando: { marginTop: 40 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 14 },
  vazio: { backgroundColor: colors.surface, borderRadius: 22, padding: 18, gap: 6 },
  vazioTitulo: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  total: { backgroundColor: colors.black, borderRadius: 30, paddingVertical: 18, paddingHorizontal: 22 },
  totalRotulo: { fontFamily: fontFamily.bold, fontSize: 14, color: 'rgba(255,255,255,0.75)' },
  totalValor: { fontFamily: fontFamily.bold, fontSize: 40, letterSpacing: -1.2, color: colors.white, marginTop: 2 },
  totalApoio: { fontFamily: fontFamily.regular, fontSize: 13, color: 'rgba(255,255,255,0.75)' },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  previsao: { gap: 8 },
  linhaMes: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mesCurto: { width: 34, fontFamily: fontFamily.semiBold, fontSize: 13, color: '#566070' },
  trilho: { flex: 1, height: 14, borderRadius: 7, backgroundColor: colors.surface, overflow: 'hidden' },
  barra: { height: 14, borderRadius: 7, backgroundColor: colors.primary },
  mesValor: { width: 96, textAlign: 'right', fontFamily: fontFamily.bold, fontSize: 13, color: colors.black },
  item: { backgroundColor: colors.surface, borderRadius: 22, padding: 12, gap: 10 },
  itemCorpo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemIcone: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  itemTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  itemSub: { fontFamily: fontFamily.regular, fontSize: 12, color: '#566070' },
  vencida: { fontFamily: fontFamily.bold, color: '#B3173A' },
  itemValor: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  lancar: { minHeight: 44, borderRadius: 16, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  lancarDestaque: { backgroundColor: colors.black },
  lancarTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  lancarTextoDestaque: { color: colors.white },
  nota: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 17, color: '#566070' },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
})
