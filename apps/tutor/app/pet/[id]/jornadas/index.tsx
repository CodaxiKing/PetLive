import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { Campo } from '../../../../src/components/Campo'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { Tocavel } from '../../../../src/components/Animacoes'
import { Etiqueta, Linha, Lista, SecaoRotulo, TONS, type Tom } from '../../../../src/components/Design'
import { Icone, type NomeIcone } from '../../../../src/components/Icone'
import { idadeEmMeses } from '../../../../src/academy/regras'
import { carregarJornadas, comecarJornada, type JornadaPet } from '../../../../src/jornadas/dados'
import { jornadaDe, jornadaSugerida, jornadasDoPet, progresso, type Jornada, type TipoJornada } from '../../../../src/jornadas/jornadas'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { useLimitesPlano } from '../../../../src/premium/useLimitesPlano'
import { dataParaExibicao, dataParaIso, hojeComoCampo } from '../../../../src/saude/types'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

const VISUAL: Record<TipoJornada, { icone: NomeIcone; tom: Tom }> = {
  filhote: { icone: 'pata', tom: 'atencao' },
  adotado: { icone: 'casa', tom: 'azul' },
  adulto: { icone: 'bandeira', tom: 'dia' },
  gestante: { icone: 'coracao', tom: 'saude' },
  pos_operatorio: { icone: 'cruz', tom: 'roxo' },
}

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
      <HeroiOnda icone="bandeira" titulo="Jornadas" subtitulo={pet.nome} />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={estilos.intro}>Roteiros com o passo a passo de cada fase. Quem divide a guarda acompanha o mesmo progresso.</Text>
        {lista == null && !erro ? <ActivityIndicator color={colors.primaryDeep} style={estilos.carregando} /> : null}
        {erro ? <Text style={estilos.erro}>{erro}</Text> : null}

        {ativas.length ? <SecaoRotulo texto="Em andamento" /> : null}
        {ativas.length ? (
          <Lista>
            {ativas.map((j) => {
              const def = jornadaDe(j.tipo)
              if (!def) return null
              const p = progresso(def, j.feitos)
              return <Linha key={j.id} icone="bandeira" tom="atencao" titulo={def.nome} sub={`${p.feitas} de ${p.total} passos · desde ${dataParaExibicao(j.inicio)}`} onPress={() => abrir(j)} />
            })}
          </Lista>
        ) : null}

        {!somenteLeitura && lista && disponiveis.length ? <SecaoRotulo texto="Começar uma jornada" /> : null}
        {!somenteLeitura && lista && nova ? (
          <View style={estilos.cartao}>
            <Text style={estilos.titulo}>{nova.jornada.nome}</Text>
            <Text style={estilos.sub}>{nova.jornada.resumo}</Text>
            <Campo rotulo={nova.jornada.rotuloInicio} mascara="data" placeholder="DD/MM/AAAA" value={nova.inicio} onChangeText={(inicio) => setNova({ jornada: nova.jornada, inicio })} maxLength={10} icone={<Icone nome="calendario" size={20} />} />
            <BotaoPrimario titulo="Começar" carregando={salvando} onPress={comecar} />
            <BotaoPrimario titulo="Escolher outra" claro desabilitado={salvando} onPress={() => setNova(null)} />
          </View>
        ) : null}
        {!somenteLeitura && lista && !nova ? (
          <View style={estilos.grade}>
            {disponiveis.map((j) => {
              const v = VISUAL[j.tipo]
              const passos = `${j.etapas.length} passos`
              return (
                <Tocavel
                  key={j.tipo}
                  accessibilityRole="button"
                  accessibilityLabel={`Começar a jornada ${j.nome}, ${passos}. ${j.resumo}`}
                  onPress={() => setNova({ jornada: j, inicio: hojeComoCampo() })}
                  estiloExterno={estilos.celula}
                  style={[estilos.bloco, { backgroundColor: TONS[v.tom].fundo }]}
                >
                  <Icone nome={v.icone} size={28} cor={TONS[v.tom].texto} espessura={2.2} />
                  <View>
                    <Text style={estilos.titulo}>{j.nome}</Text>
                    <Text style={estilos.blocoSub}>{sugerida === j.tipo ? `${passos} · sugerida` : passos}</Text>
                  </View>
                </Tocavel>
              )
            })}
          </View>
        ) : null}

        {anteriores.length ? <SecaoRotulo texto="Anteriores" /> : null}
        {anteriores.length ? (
          <Lista>
            {anteriores.map((j) => {
              const def = jornadaDe(j.tipo)
              if (!def) return null
              const p = progresso(def, j.feitos)
              const feita = j.status === 'concluida'
              return (
                <Linha
                  key={j.id}
                  icone={feita ? 'check' : 'bandeira'}
                  tom={feita ? 'ok' : 'neutro'}
                  titulo={def.nome}
                  sub={`${p.feitas} de ${p.total} passos · começou em ${dataParaExibicao(j.inicio)}`}
                  direita={<Etiqueta texto={feita ? 'Feita' : 'Encerrada'} tom={feita ? 'ok' : 'neutro'} />}
                  onPress={() => abrir(j)}
                />
              )
            })}
          </Lista>
        ) : null}
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  intro: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.text },
  carregando: { marginTop: 24 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger },
  cartao: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 12 },
  titulo: { fontFamily: fontFamily.bold, fontSize: 16, lineHeight: 21, color: colors.black },
  sub: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  celula: { flexBasis: '47%', flexGrow: 1, maxWidth: '48.5%' },
  bloco: { minHeight: 118, borderRadius: 24, padding: 16, gap: 12, justifyContent: 'space-between' },
  blocoSub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.text, marginTop: 2 },
})
