import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { Campo } from '../../../src/components/Campo'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { apagarEscore, carregarEscores, registrarEscore, type Escore } from '../../../src/fitness/dados'
import { GUIA_ESCORE, TEXTO_FAIXA, guiaDoEscore, tendenciaEscore, type FaixaEscore } from '../../../src/fitness/regras'
import { mensagemDeErro } from '../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../src/lib/erros'
import { usePets } from '../../../src/pets/PetsProvider'
import { useLimitesPlano } from '../../../src/premium/useLimitesPlano'
import { isoLocal } from '../../../src/saude/diarioRegras'
import { dataParaExibicao } from '../../../src/saude/types'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'

const COR: Record<FaixaEscore, string> = { magro: '#F2B84B', ideal: '#3BA55C', acima: '#F2B84B', obeso: '#D9534F' }

/** Silhueta vista de cima: a cintura afina nas notas baixas e some nas altas. */
function Silhueta({ escore, ativa }: { escore: number; ativa: boolean }) {
  const cintura = Math.round(10 + (escore - 1) * 3.2)
  const cor = ativa ? colors.black : colors.textMuted
  return (
    <View style={estilos.silhueta} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[estilos.peito, { backgroundColor: cor }]} />
      <View style={[estilos.cintura, { width: cintura, backgroundColor: cor }]} />
      <View style={[estilos.quadril, { backgroundColor: cor, width: Math.max(cintura, 22) }]} />
    </View>
  )
}

/**
 * Escore de condição corporal (board "Fitness: escore de condição corporal
 * com guia visual e histórico"). O tutor compara com o guia e registra;
 * a avaliação do veterinário fica marcada como tal.
 */
export default function TelaEscore() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true
  const [lista, setLista] = useState<Escore[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [escolhido, setEscolhido] = useState<number>(5)
  const [porVet, setPorVet] = useState(false)
  const [obs, setObs] = useState('')
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    if (!id) return
    try {
      setLista(await carregarEscores(id))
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
  const guia = guiaDoEscore(escolhido)!
  const ultimo = lista?.[0] ?? null
  const tendencia = lista ? tendenciaEscore(lista) : null

  async function salvar() {
    if (!pet) return
    if (obs.length > 300) return Alert.alert('Observação', 'Pode ter até 300 letras.')
    setSalvando(true)
    try {
      await registrarEscore(pet.id, { dia: isoLocal(new Date()), escore: escolhido, avaliado_por: porVet ? 'veterinario' : 'tutor', observacao: obs.trim() || null })
      setObs('')
      await carregar()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  function apagar(e: Escore) {
    Alert.alert('Apagar esta avaliação?', `${dataParaExibicao(e.dia)} · nota ${e.escore}`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: () => apagarEscore(e.id).then(carregar, (x) => Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(x)))) },
    ])
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda titulo="Condição corporal" subtitulo={pet.nome} />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {ultimo ? (
          <View style={[estilos.ultimo, { borderLeftColor: COR[guiaDoEscore(ultimo.escore)!.faixa] }]}>
            <Text style={estilos.ultimoTitulo}>
              Última avaliação: {ultimo.escore}/9 · {guiaDoEscore(ultimo.escore)!.nome}
            </Text>
            <Text style={estilos.sub}>
              {dataParaExibicao(ultimo.dia)}
              {ultimo.avaliado_por === 'veterinario' ? ' · pelo veterinário' : ''}
              {tendencia === 'subiu' ? ' · subiu desde a anterior' : tendencia === 'desceu' ? ' · desceu desde a anterior' : tendencia === 'igual' ? ' · igual à anterior' : ''}
            </Text>
            <Text style={estilos.texto}>{TEXTO_FAIXA[guiaDoEscore(ultimo.escore)!.faixa]}</Text>
          </View>
        ) : null}

        <Text style={estilos.secao}>Como ele está hoje?</Text>
        <Text style={estilos.sub}>Passe a mão nas costelas e olhe de cima e de lado. Escolha a nota que mais combina.</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.notas}>
          {GUIA_ESCORE.map((g) => (
            <Pressable
              key={g.escore}
              accessibilityRole="radio"
              accessibilityState={{ checked: escolhido === g.escore }}
              accessibilityLabel={`Nota ${g.escore}: ${g.nome}`}
              onPress={() => setEscolhido(g.escore)}
              style={[estilos.nota, escolhido === g.escore && { borderColor: COR[g.faixa], backgroundColor: colors.white }]}
            >
              <Silhueta escore={g.escore} ativa={escolhido === g.escore} />
              <Text style={[estilos.notaNumero, { color: COR[g.faixa] }]}>{g.escore}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={estilos.guia}>
          <Text style={estilos.guiaTitulo}>
            {guia.escore}/9 · {guia.nome}
          </Text>
          <Text style={estilos.texto}>
            <Text style={estilos.negrito}>Costelas: </Text>
            {guia.costelas}
          </Text>
          <Text style={estilos.texto}>
            <Text style={estilos.negrito}>Cintura e barriga: </Text>
            {guia.cintura}
          </Text>
        </View>

        {somenteLeitura ? null : (
          <>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: porVet }} onPress={() => setPorVet((v) => !v)} style={estilos.check}>
              <View style={[estilos.caixa, porVet && estilos.caixaAtiva]} />
              <Text style={estilos.texto}>Nota dada pelo veterinário na consulta</Text>
            </Pressable>
            <Campo rotulo="Observação (opcional)" placeholder="Ex.: depois de 1 mês da dieta" value={obs} onChangeText={setObs} maxLength={300} />
            <BotaoPrimario titulo="Registrar avaliação" carregando={salvando} onPress={salvar} />
          </>
        )}

        {lista == null && !erro ? <ActivityIndicator color={colors.primaryDeep} /> : null}
        {erro ? <Text style={estilos.erro}>{erro}</Text> : null}
        {lista && lista.length ? (
          <View style={estilos.bloco}>
            <Text style={estilos.secao}>Histórico</Text>
            {lista.map((e, i) => (
              <Pressable key={e.id} disabled={somenteLeitura} accessibilityHint="Toque e segure para apagar" onLongPress={() => apagar(e)} style={[estilos.item, i > 0 && estilos.divisoria]}>
                <View style={[estilos.bolinha, { backgroundColor: COR[guiaDoEscore(e.escore)!.faixa] }]} />
                <View style={estilos.flex}>
                  <Text style={estilos.itemTitulo}>
                    {e.escore}/9 · {guiaDoEscore(e.escore)!.nome}
                  </Text>
                  <Text style={estilos.sub}>
                    {dataParaExibicao(e.dia)}
                    {e.avaliado_por === 'veterinario' ? ' · veterinário' : ''}
                    {e.observacao ? ` · ${e.observacao}` : ''}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
        <Text style={estilos.aviso}>O escore ajuda a acompanhar em casa e não substitui a avaliação do veterinário.</Text>
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  ultimo: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 4, borderLeftWidth: 6 },
  ultimoTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  texto: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.text },
  negrito: { fontFamily: fontFamily.bold, color: colors.black },
  notas: { gap: 8, paddingRight: 24 },
  nota: { width: 64, alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: 18, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  notaNumero: { fontFamily: fontFamily.bold, fontSize: 16 },
  silhueta: { height: 56, alignItems: 'center', justifyContent: 'center' },
  peito: { width: 26, height: 18, borderTopLeftRadius: 13, borderTopRightRadius: 13 },
  cintura: { height: 16 },
  quadril: { height: 16, borderBottomLeftRadius: 10, borderBottomRightRadius: 10 },
  guia: { backgroundColor: colors.primarySurface, borderRadius: 20, padding: 16, gap: 6 },
  guiaTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  caixa: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.textMuted },
  caixaAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger },
  bloco: { backgroundColor: colors.surface, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  bolinha: { width: 12, height: 12, borderRadius: 6 },
  itemTitulo: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted },
})
