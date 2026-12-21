import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { Campo } from '../../../../src/components/Campo'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { Icone } from '../../../../src/components/Icone'
import { idadeEmMeses } from '../../../../src/academy/regras'
import { carregarJornadas, comecarJornada, type JornadaPet } from '../../../../src/jornadas/dados'
import { jornadaDe, jornadaSugerida, jornadasDoPet, progresso, type Jornada } from '../../../../src/jornadas/jornadas'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { useLimitesPlano } from '../../../../src/premium/useLimitesPlano'
import { dataParaExibicao, dataParaIso, hojeComoCampo } from '../../../../src/saude/types'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

/** Jornadas do pet: as em andamento, as disponíveis e as anteriores. */
export default function TelaJornadas() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [lista, setLista] = useState<JornadaPet[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [nova, setNova] = useState<{ jornada: Jornada; inicio: string } | null>(null)
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    if (!id) return
    try {
      setLista(await carregarJornadas(id))
      setErro(null)
    } catch (e) {
      setErro(mensagemDeErro(textoDeErro(e)))
    }
  }, [id])

  useFocusEffect(
    useCallback(() => {
      carregar()
    }, [carregar]),
  )

  if (!pet) return <View style={estilos.tela} />

  const ativas = (lista ?? []).filter((j) => j.status === 'ativa')
  const anteriores = (lista ?? []).filter((j) => j.status !== 'ativa')
  const disponiveis = jornadasDoPet(pet).filter((j) => !ativas.some((a) => a.tipo === j.tipo))
  const sugerida = jornadaSugerida(idadeEmMeses(pet.nascimento, new Date()))
  const abrir = (j: JornadaPet) => router.push({ pathname: '/pet/[id]/jornadas/[jornada]', params: { id: pet.id, jornada: j.id } })

  async function comecar() {
    if (!nova || !pet) return
    const inicio = dataParaIso(nova.inicio)
    if (!inicio) return Alert.alert('Data de início', 'Informe a data no formato DD/MM/AAAA.')
    setSalvando(true)
    try {
      const j = await comecarJornada(pet.id, nova.jornada.tipo, inicio)
      setNova(null)
      await carregar()
      abrir(j)
    } catch (e) {
      Alert.alert('Não deu para começar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda titulo="Jornadas" subtitulo={pet.nome} />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={estilos.intro}>Roteiros com o passo a passo de cada fase. Quem divide a guarda acompanha o mesmo progresso.</Text>
        {lista == null && !erro ? <ActivityIndicator color={colors.primaryDeep} style={estilos.carregando} /> : null}
        {erro ? <Text style={estilos.erro}>{erro}</Text> : null}

        {ativas.length ? <Text style={estilos.secao}>Em andamento</Text> : null}
        {ativas.map((j) => {
          const def = jornadaDe(j.tipo)
          if (!def) return null
          const p = progresso(def, j.feitos)
          return (
            <Pressable key={j.id} accessibilityRole="button" onPress={() => abrir(j)} style={estilos.cartao}>
              <View style={estilos.linha}>
                <View style={estilos.flex}>
                  <Text style={estilos.titulo}>{def.nome}</Text>
                  <Text style={estilos.sub}>
                    Desde {dataParaExibicao(j.inicio)} · {p.feitas} de {p.total} etapas
                  </Text>
                </View>
                <Icone nome="seta" size={16} cor={colors.textMuted} />
              </View>
              <View style={estilos.barra}>
                <View style={[estilos.barraCheia, { width: `${p.porcentagem}%` }]} />
              </View>
            </Pressable>
          )
        })}

        {!somenteLeitura && lista && disponiveis.length ? <Text style={estilos.secao}>Começar uma jornada</Text> : null}
        {!somenteLeitura && lista
          ? disponiveis.map((j) => (
              <View key={j.tipo} style={estilos.cartao}>
                <View style={estilos.linha}>
                  <View style={estilos.flex}>
                    <Text style={estilos.titulo}>
                      {j.nome}
                      {sugerida === j.tipo ? <Text style={estilos.selo}>  sugerida</Text> : null}
                    </Text>
                    <Text style={estilos.sub}>{j.resumo}</Text>
                  </View>
                </View>
                {nova?.jornada.tipo === j.tipo ? (
                  <View style={estilos.form}>
                    <Campo rotulo={j.rotuloInicio} mascara="data" placeholder="DD/MM/AAAA" value={nova.inicio} onChangeText={(inicio) => setNova({ jornada: j, inicio })} maxLength={10} />
                    <BotaoPrimario titulo="Começar" carregando={salvando} onPress={comecar} />
                    <Pressable accessibilityRole="button" onPress={() => setNova(null)} hitSlop={8}>
                      <Text style={estilos.cancelar}>Cancelar</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" onPress={() => setNova({ jornada: j, inicio: hojeComoCampo() })} style={estilos.acao} hitSlop={6}>
                    <Text style={estilos.acaoTexto}>Começar esta jornada</Text>
                  </Pressable>
                )}
              </View>
            ))
          : null}

        {anteriores.length ? <Text style={estilos.secao}>Anteriores</Text> : null}
        {anteriores.map((j) => {
          const def = jornadaDe(j.tipo)
          if (!def) return null
          const p = progresso(def, j.feitos)
          return (
            <Pressable key={j.id} accessibilityRole="button" onPress={() => abrir(j)} style={[estilos.cartao, estilos.cartaoAntigo]}>
              <Text style={estilos.titulo}>{def.nome}</Text>
              <Text style={estilos.sub}>
                {j.status === 'concluida' ? 'Concluída' : 'Encerrada'} · {p.feitas} de {p.total} etapas · começou em {dataParaExibicao(j.inicio)}
              </Text>
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  intro: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.text },
  carregando: { marginTop: 24 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  cartao: { backgroundColor: colors.surface, borderRadius: 22, padding: 16, gap: 8 },
  cartaoAntigo: { opacity: 0.8 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  titulo: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  selo: { fontFamily: fontFamily.semiBold, fontSize: 12, color: colors.primaryDeep },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19, color: colors.textMuted },
  barra: { height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' },
  barraCheia: { height: 8, borderRadius: 4, backgroundColor: colors.primaryDeep },
  form: { gap: 10 },
  acao: { minHeight: 36, justifyContent: 'center' },
  acaoTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  cancelar: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
})
