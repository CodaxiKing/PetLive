import { useRef, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { Campo } from '../../../src/components/Campo'
import { Marca } from '../../../src/components/Design'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { Icone } from '../../../src/components/Icone'
import { useLembretes } from '../../../src/lembretes/LembretesProvider'
import { dataEscrita, RESPOSTAS, sugerirPrimeiroLembrete, type RespostaVacina } from '../../../src/lembretes/primeiroLembrete'
import { LEMBRETE_FORM_VAZIO } from '../../../src/lembretes/types'
import { AVISO_SEM_SALVAR } from '../../../src/lib/cacheOffline'
import { voltarOuInicio } from '../../../src/lib/voltar'
import { pedirPermissao } from '../../../src/notificacoes/notificacoes'
import { doPet } from '../../../src/pets/artigo'
import { usePets } from '../../../src/pets/PetsProvider'
import { dataParaIso } from '../../../src/saude/types'
import { colors } from '../../../src/theme/colors'
import { shadow } from '../../../src/theme/tokens'
import { fontFamily } from '../../../src/theme/typography'

/**
 * Logo depois de cadastrar o pet: uma pergunta só, e o app já fica com o
 * primeiro aviso marcado. Quem não souber a data responde por cima.
 */
export default function PrimeiroLembrete() {
  const { id, primeiroAcesso } = useLocalSearchParams<{ id: string; primeiroAcesso?: string }>()
  const { pets } = usePets()
  const { criarLembrete, salvando } = useLembretes()
  const pet = pets.find((p) => p.id === id) ?? null
  const [resposta, setResposta] = useState<RespostaVacina | null>(null)
  const [dataCerta, setDataCerta] = useState('')
  const [hoje] = useState(() => new Date())
  const trava = useRef(false)

  const iso = dataParaIso(dataCerta)
  const sugestao = resposta && pet ? sugerirPrimeiroLembrete(resposta, pet, hoje, iso ? new Date(`${iso}T00:00:00`) : undefined) : null
  const dataInvalida = resposta === 'data' && dataCerta.replace(/\D/g, '').length === 8 && !sugestao

  function sair() {
    if (primeiroAcesso === '1') router.replace('/inicio')
    else voltarOuInicio()
  }

  async function criar() {
    if (!sugestao || !pet || trava.current) return
    trava.current = true
    try {
      const criado = await criarLembrete({ ...LEMBRETE_FORM_VAZIO, tipo: 'vacina', titulo: sugestao.titulo, pet_id: pet.id, data: sugestao.data })
      if (!criado) {
        Alert.alert('Não deu para salvar', AVISO_SEM_SALVAR)
        return
      }
      // É a hora em que o aviso faz sentido; se a pessoa recusar, o lembrete fica no app do mesmo jeito.
      await pedirPermissao().catch(() => undefined)
      sair()
    } finally {
      trava.current = false
    }
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda semVoltar icone="vacina" subtitulo="Seu primeiro lembrete" titulo={`Quando foi a última vacina ${pet ? doPet(pet) : 'do seu pet'}?`} />
      <ScrollView style={estilos.flex} contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={estilos.apoio}>Pode ser uma ideia. A gente avisa você na hora de cuidar da próxima.</Text>
        <View style={estilos.lista} accessibilityRole="radiogroup">
          {RESPOSTAS.map((r, i) => {
            const ativa = resposta === r.valor
            return (
              <Pressable key={r.valor} accessibilityRole="radio" accessibilityState={{ checked: ativa }} onPress={() => setResposta(r.valor)}
                style={[estilos.opcao, i > 0 && estilos.divisoria, ativa && estilos.opcaoAtiva]}>
                <Text style={[estilos.opcaoTexto, ativa && estilos.opcaoTextoAtivo]}>{r.rotulo}</Text>
                <Marca marcado={ativa} />
              </Pressable>
            )
          })}
        </View>
        {resposta === 'data' ? (
          <Campo rotulo="Data da última vacina" placeholder="dd/mm/aaaa" mascara="data" value={dataCerta} onChangeText={setDataCerta}
            erro={dataInvalida ? 'Confira a data. Ela precisa ser de hoje ou de antes.' : undefined} />
        ) : null}
      </ScrollView>
      <View style={estilos.rodape}>
        {sugestao ? (
          <View style={estilos.previa} accessibilityLiveRegion="polite">
            <Icone nome="sino" size={24} cor={colors.primaryDeep} />
            <View style={estilos.flex}>
              <Text style={estilos.previaTitulo}>Vamos avisar em {dataEscrita(sugestao.data)}</Text>
              <Text style={estilos.previaTexto}>{sugestao.explicacao}</Text>
            </View>
          </View>
        ) : null}
        <BotaoPrimario titulo="Criar lembrete" onPress={criar} desabilitado={!sugestao} carregando={salvando} />
        <Pressable accessibilityRole="button" onPress={sair} style={estilos.agoraNao}>
          <Text style={estilos.agoraNaoTexto}>Agora não</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
  apoio: { fontFamily: fontFamily.regular, fontSize: 16, lineHeight: 23, color: colors.textMuted },
  lista: { backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden', ...shadow.card },
  opcao: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 18, paddingVertical: 10 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  opcaoAtiva: { backgroundColor: colors.primarySurface },
  opcaoTexto: { flex: 1, fontFamily: fontFamily.semiBold, fontSize: 17, lineHeight: 23, color: colors.black },
  opcaoTextoAtivo: { fontFamily: fontFamily.extraBold },
  previa: { flexDirection: 'row', gap: 12, borderRadius: 24, padding: 16, backgroundColor: colors.primarySurface },
  previaTitulo: { fontFamily: fontFamily.extraBold, fontSize: 17, lineHeight: 23, color: colors.black },
  previaTexto: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 21, color: colors.text, marginTop: 2 },
  rodape: { gap: 8, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, backgroundColor: colors.background },
  agoraNao: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  agoraNaoTexto: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.primaryDeep },
})
