import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { CheckCircle } from 'phosphor-react-native/src/icons/CheckCircle'
import { CircleIcon as Circle } from 'phosphor-react-native/src/icons/Circle'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { carregarJornadas, encerrarJornada, marcarEtapa, type JornadaPet } from '../../../../src/jornadas/dados'
import { jornadaDe, progresso, rotaDoDestino, situacaoDasEtapas, type SituacaoEtapa } from '../../../../src/jornadas/jornadas'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { useLimitesPlano } from '../../../../src/premium/useLimitesPlano'
import { isoLocal } from '../../../../src/saude/diarioRegras'
import { dataParaExibicao } from '../../../../src/saude/types'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

const ROTULO: Record<SituacaoEtapa, string | null> = { feita: null, atrasada: 'Atrasada', agora: 'Agora', depois: null }

/** Etapas de uma jornada, com a data sugerida e o atalho para fazer no app. */
export default function TelaJornada() {
  const { id, jornada: jornadaId } = useLocalSearchParams<{ id: string; jornada: string }>()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true
  const [j, setJ] = useState<JornadaPet | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [marcando, setMarcando] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    if (!id) return
    try {
      const lista = await carregarJornadas(id)
      setJ(lista.find((x) => x.id === jornadaId) ?? null)
      setErro(null)
    } catch (e) {
      setErro(mensagemDeErro(textoDeErro(e)))
    }
  }, [id, jornadaId])

  useFocusEffect(
    useCallback(() => {
      carregar()
    }, [carregar]),
  )

  const def = j ? jornadaDe(j.tipo) : null
  if (!pet) return <View style={estilos.tela} />

  const ativa = j?.status === 'ativa' && !somenteLeitura
  const hoje = isoLocal(new Date())
  const etapas = j && def ? situacaoDasEtapas(def, j.inicio, j.feitos, hoje) : []
  const p = j && def ? progresso(def, j.feitos) : null

  async function alternar(etapa: string, feita: boolean) {
    if (!j || !ativa) return
    setMarcando(etapa)
    try {
      const feitos = await marcarEtapa(j.id, etapa, feita)
      setJ({ ...j, feitos })
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setMarcando(null)
    }
  }

  function encerrar() {
    if (!j) return
    const completa = p && p.feitas === p.total
    Alert.alert(completa ? 'Concluir a jornada?' : 'Encerrar a jornada?', 'Ela sai de "Em andamento" e fica nas anteriores, com o que foi feito.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: completa ? 'Concluir' : 'Encerrar',
        onPress: () => {
          encerrarJornada(j.id, completa ? 'concluida' : 'encerrada').then(() => router.back(), (e) => Alert.alert('Não deu para encerrar', mensagemDeErro(textoDeErro(e))))
        },
      },
    ])
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="bandeira" titulo={def?.nome ?? 'Jornada'} subtitulo={pet.nome} />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        {!j && !erro ? <ActivityIndicator color={colors.primaryDeep} style={estilos.carregando} /> : null}
        {erro ? <Text style={estilos.erro}>{erro}</Text> : null}
        {j && def && p ? (
          <>
            <View style={estilos.resumo}>
              <Text style={estilos.resumoTexto}>
                {p.feitas} de {p.total} etapas · começou em {dataParaExibicao(j.inicio)}
              </Text>
              <View style={estilos.barra}>
                <View style={[estilos.barraCheia, { width: `${p.porcentagem}%` }]} />
              </View>
            </View>
            <View style={estilos.lista}>
              {etapas.map(({ etapa, data, situacao }, i) => {
                const feita = situacao === 'feita'
                const rotulo = ROTULO[situacao]
                return (
                  <View key={etapa.id} style={[estilos.etapa, i > 0 && estilos.divisoria]}>
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: feita, disabled: !ativa }}
                      accessibilityLabel={etapa.titulo}
                      disabled={!ativa || marcando === etapa.id}
                      onPress={() => alternar(etapa.id, !feita)}
                      hitSlop={8}
                    >
                      {feita ? <CheckCircle size={28} weight="fill" color={colors.successText} /> : <Circle size={28} color={situacao === 'atrasada' ? colors.warningText : colors.textMuted} />}
                    </Pressable>
                    <View style={estilos.flex}>
                      <Text style={[estilos.etapaTitulo, feita && estilos.etapaFeita]}>{etapa.titulo}</Text>
                      <Text style={estilos.data}>
                        {dataParaExibicao(data)}
                        {rotulo ? <Text style={situacao === 'atrasada' ? estilos.atrasada : estilos.agora}>  {rotulo}</Text> : null}
                      </Text>
                      <Text style={estilos.texto}>{etapa.texto}</Text>
                      {etapa.destino || etapa.artigo ? (
                        <View style={estilos.atalhos}>
                          {etapa.destino ? (
                            <Pressable accessibilityRole="link" onPress={() => router.push(rotaDoDestino(etapa.destino!, pet.id))} hitSlop={6}>
                              <Text style={estilos.atalho}>Abrir no app</Text>
                            </Pressable>
                          ) : null}
                          {etapa.artigo ? (
                            <Pressable accessibilityRole="link" onPress={() => router.push(rotaDoDestino('academy', pet.id, etapa.artigo))} hitSlop={6}>
                              <Text style={estilos.atalho}>Ler na Academy</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  </View>
                )
              })}
            </View>
            {ativa ? (
              <Pressable accessibilityRole="button" onPress={encerrar} style={estilos.encerrar} hitSlop={8}>
                <Text style={estilos.encerrarTexto}>{p.feitas === p.total ? 'Concluir a jornada' : 'Encerrar a jornada'}</Text>
              </Pressable>
            ) : null}
            <Text style={estilos.aviso}>As datas são sugestões. Vacinas, exames e retornos seguem o que o veterinário marcar.</Text>
          </>
        ) : null}
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  carregando: { marginTop: 24 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger },
  resumo: { backgroundColor: colors.primarySurface, borderRadius: 20, padding: 14, gap: 8 },
  resumoTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  barra: { height: 8, borderRadius: 4, backgroundColor: colors.white, overflow: 'hidden' },
  barraCheia: { height: 8, borderRadius: 4, backgroundColor: colors.primaryDeep },
  lista: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 4 },
  etapa: { flexDirection: 'row', gap: 12, paddingVertical: 14 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  etapaTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  etapaFeita: { color: colors.textMuted, textDecorationLine: 'line-through' },
  data: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  atrasada: { fontFamily: fontFamily.bold, color: colors.warningText },
  agora: { fontFamily: fontFamily.bold, color: colors.primaryDeep },
  texto: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19, color: colors.text, marginTop: 4 },
  atalhos: { flexDirection: 'row', gap: 16, marginTop: 6 },
  atalho: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.primaryDeep },
  encerrar: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  encerrarTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.textMuted },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
})
