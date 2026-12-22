import { shadow } from '../../../src/theme/tokens'
import { CaixaFoto } from '../../../src/components/CaixaFoto'
import { PILULA, RotuloCampo } from '../../../src/components/Design'
import { Campo } from '../../../src/components/Campo'
import { useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../src/auth/AuthProvider'
import { Tocavel } from '../../../src/components/Animacoes'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { enviarAvaliacao, TAGS, TEXTO_NOTA, type Tag } from '../../../src/loja/avaliacoes'
import { escolherFoto, type AtivoFoto } from '../../../src/pets/CampoFoto'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'
import { textoDeErro } from '../../../src/lib/erros'

/** Avaliar loja e serviço (protótipo Avaliar). */
export default function AvaliarPedido() {
  const { id, loja } = useLocalSearchParams<{ id: string; loja?: string }>()
  const { user } = useAuth()
  const [nota, setNota] = useState(0)
  const [tags, setTags] = useState<Tag[]>([])
  const [texto, setTexto] = useState('')
  const [foto, setFoto] = useState<AtivoFoto | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function enviar() {
    if (!user || !id) return
    setEnviando(true)
    setErro(null)
    try {
      await enviarAvaliacao(user.id, id, nota, tags, texto, foto)
      Alert.alert('Obrigado!', 'Sua avaliação ajuda outros tutores.')
      router.back()
    } catch (e) {
      setErro(textoDeErro(e))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda icone="estrela" subtitulo={loja ?? 'Loja'} titulo="Como foi o atendimento?" />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={estilos.cartaoNota}>
        <View style={estilos.estrelas} accessibilityRole="adjustable" accessibilityValue={{ min: 0, max: 5, now: nota }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Tocavel key={n} accessibilityRole="button" accessibilityLabel={`${n} estrela${n > 1 ? 's' : ''}`} onPress={() => setNota(n)} hitSlop={6}>
              <Text style={[estilos.estrela, n <= nota && estilos.estrelaCheia]}>★</Text>
            </Tocavel>
          ))}
        </View>
        <Text style={estilos.notaTexto}>{TEXTO_NOTA[nota] || 'Toque nas estrelas'}</Text>
        </View>

        <RotuloCampo texto="O que foi bom?" />
        <View style={estilos.chips}>
          {TAGS.map((t) => {
            const ativo = tags.includes(t.valor)
            return (
              <Tocavel key={t.valor} accessibilityRole="checkbox" accessibilityState={{ checked: ativo }} onPress={() => setTags((l) => (ativo ? l.filter((x) => x !== t.valor) : [...l, t.valor]))} style={[estilos.chip, ativo && estilos.chipAtivo]}>
                <Text style={[estilos.chipTexto, ativo && estilos.textoClaro]}>{t.rotulo}</Text>
              </Tocavel>
            )
          })}
        </View>

        <Campo rotulo="Conte como foi" placeholder="Opcional" value={texto} onChangeText={setTexto} multiline maxLength={600} />
        <CaixaFoto titulo="Adicionar foto" uri={foto?.uri} onPress={() => escolherFoto('galeria', true).then((f) => f && setFoto(f))} />
        <Text style={estilos.nota}>A avaliação fica pública com seu primeiro nome. A loja pode responder uma vez.</Text>
        {erro ? <Text style={estilos.erro} accessibilityRole="alert">{erro}</Text> : null}
      </ScrollView>
      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Enviar avaliação" carregando={enviando} desabilitado={nota === 0} onPress={enviar} />
      </View>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  cartaoNota: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 16, gap: 4, ...shadow.card },
  estrelas: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
  estrela: { fontSize: 42, color: colors.border },
  estrelaCheia: { color: '#E5A823' },
  notaTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: PILULA.base,
  chipAtivo: PILULA.ativa,
  chipTexto: PILULA.texto,
  textoClaro: PILULA.textoAtivo,
  nota: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.textMuted },
  erro: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.danger },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
})
