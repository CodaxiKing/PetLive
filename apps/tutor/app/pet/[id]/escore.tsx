import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Svg, { Ellipse, Path } from 'react-native-svg'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { Campo } from '../../../src/components/Campo'
import { Aviso, Linha, Lista, SecaoRotulo } from '../../../src/components/Design'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { Interruptor } from '../../../src/components/Interruptor'
import { apagarEscore, carregarEscores, registrarEscore, type Escore } from '../../../src/fitness/dados'
import { GUIA_ESCORE, TEXTO_FAIXA, guiaDoEscore, tendenciaEscore, type FaixaEscore } from '../../../src/fitness/regras'
import { mensagemDeErro } from '../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../src/lib/erros'
import { artigo } from '../../../src/pets/artigo'
import { usePets } from '../../../src/pets/PetsProvider'
import { useLimitesPlano } from '../../../src/premium/useLimitesPlano'
import { especieDoMapa } from '../../../src/saude/corpoRegras'
import { isoLocal } from '../../../src/saude/diarioRegras'
import { SilhuetaPet } from '../../../src/saude/SilhuetaPet'
import { dataParaExibicao } from '../../../src/saude/types'
import { colors } from '../../../src/theme/colors'
import { shadow } from '../../../src/theme/tokens'
import { fontFamily } from '../../../src/theme/typography'

const COR: Record<FaixaEscore, string> = { magro: '#F2B84B', ideal: '#3BA55C', acima: '#F2B84B', obeso: '#D9534F' }

/** Pet visto de cima: a cintura afina nas notas baixas e some nas altas. */
function VistaDeCima({ escore }: { escore: number }) {
  const barriga = (escore - 1) / 8
  const cintura = 9 + barriga * 21
  const quadril = 17 + barriga * 9
  const peito = 20 + barriga * 5
  const x = (meia: number) => [40 - meia, 40 + meia]
  const [pe, pd] = x(peito)
  const [ce, cd] = x(cintura)
  const [qe, qd] = x(quadril)
  return (
    <Svg width="100%" height={112} viewBox="0 0 80 130" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d="M40 112 Q44 120 40 127" fill="none" stroke={colors.primary} strokeWidth={6} strokeLinecap="round" />
      <Path
        d={`M40 28 C${pd} 28 ${pd + 2} 44 ${pd} 56 C${pd - 1} 66 ${cd} 70 ${cd} 80 C${cd} 88 ${qd} 90 ${qd} 100 C${qd} 112 50 116 40 116 C30 116 ${qe} 112 ${qe} 100 C${qe} 90 ${ce} 88 ${ce} 80 C${ce} 70 ${pe + 1} 66 ${pe} 56 C${pe - 2} 44 ${pe} 28 40 28 Z`}
        fill={colors.primary}
      />
      <Ellipse cx={26} cy={22} rx={5} ry={10} fill="#74BEEB" />
      <Ellipse cx={54} cy={22} rx={5} ry={10} fill="#74BEEB" />
      <Ellipse cx={40} cy={20} rx={13} ry={16} fill="#74BEEB" />
    </Svg>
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
      <HeroiOnda icone="balanca" titulo="Condição corporal" subtitulo={pet.nome} />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {ultimo ? (
          <Aviso
            tom={guiaDoEscore(ultimo.escore)!.faixa === 'ideal' ? 'ok' : 'atencao'}
            titulo={`Última avaliação: ${ultimo.escore}/9 · ${guiaDoEscore(ultimo.escore)!.nome}`}
            sub={`${dataParaExibicao(ultimo.dia)}${ultimo.avaliado_por === 'veterinario' ? ' · pelo veterinário' : ''}${tendencia === 'subiu' ? ' · subiu desde a anterior' : tendencia === 'desceu' ? ' · desceu desde a anterior' : tendencia === 'igual' ? ' · igual à anterior' : ''}\n${TEXTO_FAIXA[guiaDoEscore(ultimo.escore)!.faixa]}`}
          />
        ) : null}

        <Text style={estilos.intro}>Passe a mão nas costelas e olhe de cima e de lado. Escolha a nota que mais parece.</Text>
        <View style={estilos.desenho}>
          <View style={estilos.lado}>
            <SilhuetaPet especie={especieDoMapa(pet.especie)} lado="esquerdo" pontos={[]} descricao={`${pet.nome} de lado`} />
            <Text style={estilos.legenda}>De lado</Text>
          </View>
          <View style={estilos.cima}>
            <VistaDeCima escore={escolhido} />
            <Text style={estilos.legenda}>De cima</Text>
          </View>
        </View>

        <View style={estilos.notasBloco}>
          <Text style={estilos.rotulo}>Nota de 1 (muito magr{artigo(pet)}) a 9 (muito acima)</Text>
          <View style={estilos.notas} accessibilityRole="radiogroup">
            {GUIA_ESCORE.map((g) => {
              const ativa = escolhido === g.escore
              return (
                <Pressable
                  key={g.escore}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: ativa }}
                  accessibilityLabel={`Nota ${g.escore}: ${g.nome}`}
                  onPress={() => setEscolhido(g.escore)}
                  style={[estilos.nota, ativa && estilos.notaAtiva]}
                >
                  <Text style={[estilos.notaNumero, ativa && estilos.notaNumeroAtivo]}>{g.escore}</Text>
                </Pressable>
              )
            })}
          </View>
        </View>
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
            <Lista>
              <Linha titulo="Nota dada pelo veterinário" direita={<Interruptor rotulo="Nota dada pelo veterinário" ligado={porVet} onToggle={() => setPorVet((v) => !v)} />} />
            </Lista>
            <Campo rotulo="Observação (opcional)" placeholder="Ex.: depois de 1 mês da dieta" value={obs} onChangeText={setObs} maxLength={300} />
            <BotaoPrimario titulo="Registrar avaliação" carregando={salvando} onPress={salvar} />
          </>
        )}

        {lista == null && !erro ? <ActivityIndicator color={colors.primaryDeep} /> : null}
        {erro ? <Text style={estilos.erro}>{erro}</Text> : null}
        {lista && lista.length ? <SecaoRotulo texto="Histórico" /> : null}
        {lista && lista.length ? (
          <View style={estilos.bloco}>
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
        <Text style={estilos.aviso}>A nota ajuda a acompanhar em casa e não substitui a avaliação do veterinário.</Text>
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  intro: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 23, color: colors.text },
  desenho: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, backgroundColor: colors.surface, borderRadius: 24, padding: 16, ...shadow.card },
  lado: { flex: 5, minWidth: 0, gap: 4 },
  cima: { flex: 2, minWidth: 0, gap: 4, alignItems: 'center' },
  legenda: { fontFamily: fontFamily.semiBold, fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  texto: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.text },
  negrito: { fontFamily: fontFamily.bold, color: colors.black },
  notasBloco: { gap: 8 },
  rotulo: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 21, color: colors.black },
  notas: { flexDirection: 'row', gap: 6 },
  nota: { flex: 1, minWidth: 0, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  notaAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  notaNumero: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  notaNumeroAtivo: { color: colors.white },
  guia: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 8, ...shadow.card },
  guiaTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger },
  bloco: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  bolinha: { width: 12, height: 12, borderRadius: 6 },
  itemTitulo: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
})
