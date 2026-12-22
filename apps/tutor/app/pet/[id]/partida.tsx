import { useState } from 'react'
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { Campo } from '../../../src/components/Campo'
import { Linha, Lista, SecaoRotulo } from '../../../src/components/Design'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { Icone } from '../../../src/components/Icone'
import { mensagemDeErro } from '../../../src/lib/cacheOffline'
import { registrarPartida } from '../../../src/pets/memorial'
import { doPet, oPet } from '../../../src/pets/artigo'
import { usePets } from '../../../src/pets/PetsProvider'
import { dataParaIso, hojeComoCampo } from '../../../src/saude/types'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'
import { textoDeErro } from '../../../src/lib/erros'

/**
 * Registrar a partida (protótipos RegistrarPartida e ConfirmarPartida): data,
 * mensagem opcional e o que muda. Só a folha de confirmação grava, para
 * evitar o toque sem querer. Tom sereno, sem pressa.
 */
export default function TelaPartida() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets, recarregar } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null
  const [data, setData] = useState(hojeComoCampo())
  const [mensagem, setMensagem] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [salvando, setSalvando] = useState(false)

  if (!pet) return <View style={estilos.tela} />
  const nome = pet.nome
  const dono = doPet(pet)

  function continuar() {
    const iso = dataParaIso(data)
    if (!iso || iso > new Date().toISOString().slice(0, 10)) {
      Alert.alert('Confira a data', 'Use o formato DD/MM/AAAA, até hoje.')
      return
    }
    setConfirmando(true)
  }

  async function registrar() {
    const iso = dataParaIso(data)
    if (!iso || !pet) return
    setSalvando(true)
    try {
      await registrarPartida(pet.id, iso, mensagem)
      await recarregar()
      setConfirmando(false)
      router.replace({ pathname: '/pet/[id]/memorial', params: { id: pet.id } })
    } catch (e) {
      Alert.alert('Não deu para registrar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  const muda = [
    { titulo: 'Lembretes e avisos param', sub: `Nada mais toca para ${oPet(pet)}` },
    { titulo: 'As lembranças ficam', sub: 'Fotos e linha do tempo guardadas' },
    { titulo: 'Álbum de lembranças', sub: 'Você pode baixar quando quiser' },
  ]

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda icone="coracao" tema="roxo" subtitulo={nome} titulo="Registrar a partida" />
      <ScrollView style={estilos.flex} contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={estilos.intro}>
          Sentimos muito pela partida {dono}. Quando quiser, registre aqui. Nada será apagado.
        </Text>
        <Campo rotulo="Data" mascara="data" placeholder="DD/MM/AAAA" value={data} onChangeText={setData} maxLength={10} icone={<Icone nome="calendario" size={20} />} />
        <Campo
          rotulo="Uma mensagem para guardar (opcional)"
          placeholder={`Obrigado por tudo, ${nome}.`}
          value={mensagem}
          onChangeText={setMensagem}
          maxLength={300}
          multiline
        />
        <SecaoRotulo texto="O que muda no app" />
        <Lista>
          {muda.map((item) => (
            <Linha key={item.titulo} icone="check" tom="ok" titulo={item.titulo} sub={item.sub} />
          ))}
        </Lista>
        <Text style={estilos.apoio}>Foi sem querer? Dá para reativar depois.</Text>
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Continuar" onPress={continuar} />
        <BotaoPrimario titulo="Voltar" claro onPress={() => router.back()} />
      </View>

      <Modal visible={confirmando} transparent animationType="slide" onRequestClose={() => setConfirmando(false)}>
        <Pressable style={estilos.fundoFolha} onPress={() => !salvando && setConfirmando(false)} accessibilityLabel="Fechar">
          <Pressable style={estilos.folha}>
            <View style={estilos.alca} />
            <Text style={estilos.folhaTitulo}>Registrar a partida {dono}?</Text>
            <Text style={estilos.folhaTexto}>
              Os lembretes e avisos {dono} serão pausados, e os links e acessos de cuidador, encerrados. Nada é apagado.
            </Text>
            <Text style={estilos.folhaNota}>
              Foi sem querer? Você pode <Text style={estilos.negrito}>desfazer a qualquer momento</Text> na tela Em memória.
            </Text>
            <BotaoPrimario titulo="Registrar com carinho" carregando={salvando} onPress={registrar} />
            <Pressable accessibilityRole="button" disabled={salvando} onPress={() => setConfirmando(false)} style={estilos.botaoVoltar}>
              <Text style={estilos.botaoVoltarTexto}>Voltar</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  intro: { fontFamily: fontFamily.regular, fontSize: 16, lineHeight: 24, color: '#566070' },
  apoio: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 23, color: colors.text },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, gap: 10 },
  fundoFolha: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  folha: { backgroundColor: colors.white, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 24, paddingBottom: 32, gap: 14 },
  alca: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#D5DAE2' },
  folhaTitulo: { fontFamily: fontFamily.bold, fontSize: 24, letterSpacing: -0.5, color: colors.black },
  folhaTexto: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 22, color: '#566070' },
  folhaNota: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: '#2B3A4A', backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden', padding: 14 },
  negrito: { fontFamily: fontFamily.bold },
  botaoVoltar: { height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: '#E1E6EE', alignItems: 'center', justifyContent: 'center' },
  botaoVoltarTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
})
