import { useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../../../src/auth/AuthProvider'
import { BotaoPrimario } from '../../../../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../../../../src/components/HeroiOnda'
import { mensagemDeErro } from '../../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../../src/lib/erros'
import { usePets } from '../../../../../src/pets/PetsProvider'
import { CamposAcompanhamento, acompanhamentoVazio, lerAcompanhamento } from '../../../../../src/saude/CamposAcompanhamento'
import { criarRegistro, enviarFotoCorpo, removerFotoCorpo } from '../../../../../src/saude/corpo'
import { AVISO_MAPA } from '../../../../../src/saude/corpoRegras'
import { colors } from '../../../../../src/theme/colors'
import { fontFamily } from '../../../../../src/theme/typography'

/** Novo acompanhamento de uma marcação: data, tamanho, anotação e foto. */
export default function RegistroMarcacao() {
  const { id, marcacao: marcacaoId } = useLocalSearchParams<{ id: string; marcacao: string }>()
  const { user } = useAuth()
  const { pets } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null
  const [form, setForm] = useState(acompanhamentoVazio)
  const [salvando, setSalvando] = useState(false)

  if (!pet) return <View style={estilos.tela} />

  async function salvar() {
    if (!pet || !user || !marcacaoId) return
    const lido = lerAcompanhamento(form)
    if ('erro' in lido) return Alert.alert('Confira o registro', lido.erro)
    setSalvando(true)
    let enviada: string | null = null
    try {
      if (form.foto) enviada = await enviarFotoCorpo(user.id, pet.id, form.foto.uri, form.foto.mimeType)
      await criarRegistro(marcacaoId, { ...lido, foto_path: enviada })
      router.back()
    } catch (e) {
      if (enviada) await removerFotoCorpo(enviada)
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda icone="camera" subtitulo={pet.nome} titulo="Acompanhamento" />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={estilos.intro}>Como a marcação está neste dia. Preencha o tamanho, uma anotação ou uma foto.</Text>
        <CamposAcompanhamento valor={form} onMudar={setForm} />
        <Text style={estilos.aviso}>{AVISO_MAPA}</Text>
      </ScrollView>
      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Salvar" carregando={salvando} onPress={salvar} />
      </View>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 10 },
  intro: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
})
