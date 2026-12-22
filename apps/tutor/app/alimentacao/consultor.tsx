import { useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { MagnifyingGlass } from 'phosphor-react-native/src/icons/MagnifyingGlass'
import { BotaoPrimario } from '../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { AVISO_CONSULTOR, BASE_ALIMENTOS, ROTULO_NIVEL, SEM_RESULTADO, consultarAlimentos, type AlimentoConsulta, type Especie, type NivelAlimento } from '../../src/alimentacao/consultor'
import { usePets } from '../../src/pets/PetsProvider'
import { textoRevisao } from '../../src/sos/conteudo'
import { usePacoteEmergencia } from '../../src/sos/pacote'
import { colors } from '../../src/theme/colors'
import { fontFamily } from '../../src/theme/typography'

const SELO: Record<NivelAlimento, { fundo: string; cor: string }> = {
  seguro: { fundo: '#DDF3E4', cor: '#1F6B3A' },
  moderacao: { fundo: '#FFF0C9', cor: '#8A6414' },
  toxico: { fundo: '#FDE0E6', cor: '#A3324F' },
}

const ESPECIES: { valor: Especie | null; rotulo: string }[] = [
  { valor: 'cao', rotulo: 'Cão' },
  { valor: 'gato', rotulo: 'Gato' },
  { valor: null, rotulo: 'Os dois' },
]

/**
 * Consultor de alimentos: "posso dar isso?". Busca um alimento e mostra se
 * é seguro, pede moderação ou é tóxico, com atalho para o guia de
 * intoxicação e o SOS. Funciona sem internet (base no app e pacote de
 * emergência guardado).
 */
export default function TelaConsultor() {
  const { pet: petId } = useLocalSearchParams<{ pet?: string }>()
  const { pets } = usePets()
  const pet = pets.find((p) => p.id === petId) ?? null
  const pacote = usePacoteEmergencia()
  const [busca, setBusca] = useState('')
  const [especie, setEspecie] = useState<Especie | null>(pet ? (pet.especie === 'gato' ? 'gato' : 'cao') : 'cao')

  const itens = useMemo(() => consultarAlimentos(BASE_ALIMENTOS, pacote.toxicos, busca, especie), [pacote, busca, especie])

  const abrir = (a: AlimentoConsulta) => {
    if (a.toxicoId) router.push({ pathname: '/sos/intoxicacao', params: { item: a.toxicoId } })
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="tigela" titulo="Posso dar isso?" subtitulo={pet?.nome ?? 'Consultor de alimentos'} />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={estilos.busca}>
          <MagnifyingGlass size={20} color={colors.black} />
          <TextInput
            value={busca}
            onChangeText={setBusca}
            placeholder="Buscar alimento: cenoura, uva, ovo..."
            placeholderTextColor={colors.textMuted}
            style={estilos.buscaCampo}
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Buscar alimento"
          />
        </View>

        <View style={estilos.pills} accessibilityRole="radiogroup">
          {ESPECIES.map((e) => (
            <Pressable key={e.rotulo} accessibilityRole="radio" accessibilityState={{ checked: especie === e.valor }} onPress={() => setEspecie(e.valor)} style={[estilos.pill, especie === e.valor && estilos.pillAtiva]}>
              <Text style={[estilos.pillTexto, especie === e.valor && estilos.pillTextoAtivo]}>{e.rotulo}</Text>
            </Pressable>
          ))}
        </View>

        {itens.length === 0 ? (
          <View style={estilos.vazio}>
            <Text style={estilos.vazioTexto}>{SEM_RESULTADO}</Text>
          </View>
        ) : (
          <View style={estilos.lista}>
            {itens.map((a, i) => {
              const selo = SELO[a.nivel]
              const so = a.especies.length === 1 && !especie ? (a.especies[0] === 'gato' ? ' · só gatos' : ' · só cães') : ''
              return (
                <Pressable
                  key={a.id}
                  disabled={!a.toxicoId}
                  accessibilityRole={a.toxicoId ? 'button' : 'text'}
                  accessibilityLabel={`${a.nome}: ${ROTULO_NIVEL[a.nivel]}. ${a.nota}`}
                  accessibilityHint={a.toxicoId ? 'Abre sintomas e o que fazer' : undefined}
                  onPress={() => abrir(a)}
                  style={[estilos.item, i > 0 && estilos.divisoria]}
                >
                  <View style={estilos.itemTopo}>
                    <Text style={estilos.itemNome}>{a.nome}</Text>
                    <View style={[estilos.selo, { backgroundColor: selo.fundo }]}>
                      <Text style={[estilos.seloTexto, { color: selo.cor }]}>{ROTULO_NIVEL[a.nivel]}</Text>
                    </View>
                  </View>
                  <Text style={estilos.nota}>
                    {a.nota}
                    {so}
                  </Text>
                  {a.toxicoId ? <Text style={estilos.acao}>Comeu? Veja o que fazer</Text> : null}
                </Pressable>
              )
            })}
          </View>
        )}

        <View style={estilos.sos}>
          <Text style={estilos.sosTitulo}>Ele já comeu algo e passou mal?</Text>
          <Text style={estilos.sosTexto}>Vômito, tremor, fraqueza ou convulsão pedem clínica agora.</Text>
          <BotaoPrimario titulo="Abrir o SOS" fundo={colors.danger} onPress={() => router.navigate('/sos')} />
        </View>

        <Text style={estilos.aviso}>{AVISO_CONSULTOR}</Text>
        <Text style={estilos.aviso}>{textoRevisao(pacote)}</Text>
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  busca: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, borderRadius: 26, paddingHorizontal: 18, backgroundColor: colors.surface },
  buscaCampo: { flex: 1, fontFamily: fontFamily.medium, fontSize: 15, color: colors.black },
  pills: { flexDirection: 'row', gap: 8 },
  pill: { minHeight: 40, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 16, backgroundColor: colors.white },
  pillAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  pillTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pillTextoAtivo: { color: colors.white },
  lista: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 6 },
  item: { paddingVertical: 12, gap: 4 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  itemTopo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemNome: { flex: 1, fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  selo: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  seloTexto: { fontFamily: fontFamily.bold, fontSize: 13 },
  nota: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19, color: colors.text },
  acao: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.danger, marginTop: 2 },
  vazio: { backgroundColor: colors.surface, borderRadius: 24, padding: 18 },
  vazioTexto: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.text },
  sos: { backgroundColor: colors.dangerSurface, borderRadius: 24, padding: 18, gap: 8 },
  sosTitulo: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  sosTexto: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19, color: colors.text },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
})
