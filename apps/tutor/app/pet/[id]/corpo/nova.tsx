import { useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../../src/auth/AuthProvider'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { CamposAcompanhamento, acompanhamentoEmBranco, acompanhamentoVazio, lerAcompanhamento } from '../../../../src/saude/CamposAcompanhamento'
import { criarMarcacao, enviarFotoCorpo, removerFotoCorpo } from '../../../../src/saude/corpo'
import { AVISO_MAPA, LIMITE_DESCRICAO_MARCACAO, MAPA, TIPOS_MARCACAO, especieDoMapa, regiaoDoPonto, rotuloRegiao, type Lado, type TipoMarcacao } from '../../../../src/saude/corpoRegras'
import { isoLocal } from '../../../../src/saude/diarioRegras'
import { SilhuetaPet } from '../../../../src/saude/SilhuetaPet'
import { dataParaIso } from '../../../../src/pets/types'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

const numero = (bruto: string | undefined, max: number, padrao: number) => {
  const n = Number(bruto)
  return Number.isFinite(n) && n >= 0 && n <= max ? n : padrao
}

/**
 * Nova marcação no ponto tocado no mapa: o tipo, uma descrição curta e, se
 * o tutor quiser, já o primeiro acompanhamento (tamanho, anotação e foto).
 * O ponto pode ser ajustado tocando de novo na silhueta.
 */
export default function NovaMarcacao() {
  const params = useLocalSearchParams<{ id: string; lado?: string; x?: string; y?: string }>()
  const { user } = useAuth()
  const { pets } = usePets()
  const pet = pets.find((p) => p.id === params.id) ?? null
  const lado: Lado = params.lado === 'direito' ? 'direito' : 'esquerdo'

  const [ponto, setPonto] = useState(() => ({ x: numero(params.x, MAPA.largura, 160), y: numero(params.y, MAPA.altura, 95) }))
  const [tipo, setTipo] = useState<TipoMarcacao | null>(null)
  const [descricao, setDescricao] = useState('')
  const [form, setForm] = useState(acompanhamentoVazio)
  const [salvando, setSalvando] = useState(false)

  if (!pet) return <View style={estilos.tela} />
  const regiao = regiaoDoPonto(ponto.x, ponto.y)

  async function salvar() {
    if (!pet || !user) return
    if (!tipo) return Alert.alert('O que você notou?', 'Escolha o tipo da marcação.')
    const notada = dataParaIso(form.data)
    if (!notada || notada > isoLocal(new Date())) return Alert.alert('Confira a data', 'Use DD/MM/AAAA, sem data no futuro.')
    const emBranco = acompanhamentoEmBranco(form)
    const lido = emBranco ? null : lerAcompanhamento(form)
    if (lido && 'erro' in lido) return Alert.alert('Confira o registro', lido.erro)

    setSalvando(true)
    let enviada: string | null = null
    try {
      if (form.foto) enviada = await enviarFotoCorpo(user.id, pet.id, form.foto.uri, form.foto.mimeType)
      const marcacaoId = await criarMarcacao(
        pet.id,
        { lado, x: ponto.x, y: ponto.y, regiao, tipo, descricao: descricao.trim() || null, notada_em: notada },
        lido ? { ...lido, foto_path: enviada } : null,
      )
      router.replace({ pathname: '/pet/[id]/corpo/[marcacao]', params: { id: pet.id, marcacao: marcacaoId } })
    } catch (e) {
      if (enviada) await removerFotoCorpo(enviada)
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda subtitulo={pet.nome} titulo="Nova marcação" />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <SilhuetaPet especie={especieDoMapa(pet.especie)} lado={lado} pontos={[]} destaque={ponto} onTocar={setPonto} descricao={`Ponto marcado: ${rotuloRegiao(regiao, lado)}`} />
        <Text style={estilos.regiao}>{rotuloRegiao(regiao, lado)}</Text>
        <Text style={estilos.sub}>Toque na silhueta para ajustar o ponto.</Text>

        <Text style={estilos.secao}>O que você notou?</Text>
        <View style={estilos.pilulas} accessibilityRole="radiogroup">
          {TIPOS_MARCACAO.map((t) => (
            <Pressable key={t.valor} accessibilityRole="radio" accessibilityState={{ checked: tipo === t.valor }} onPress={() => setTipo(t.valor)} style={[estilos.pilula, tipo === t.valor && estilos.pilulaMarcada]}>
              <Text style={[estilos.pilulaTexto, tipo === t.valor && estilos.pilulaTextoMarcado]}>{t.rotulo}</Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={descricao}
          onChangeText={setDescricao}
          placeholder="Descrição curta (opcional), ex.: caroço mole perto da axila"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Descrição curta"
          maxLength={LIMITE_DESCRICAO_MARCACAO}
          style={estilos.descricao}
        />

        <Text style={estilos.secao}>Como está hoje</Text>
        <Text style={estilos.sub}>A data vale como o dia em que você notou. Tamanho, anotação e foto são opcionais.</Text>
        <CamposAcompanhamento valor={form} onMudar={setForm} />

        <Text style={estilos.aviso}>{AVISO_MAPA}</Text>
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Salvar marcação" carregando={salvando} onPress={salvar} />
      </View>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 10 },
  regiao: { fontFamily: fontFamily.bold, fontSize: 17, color: colors.black, marginTop: 2 },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  pilulas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pilula: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.disabled },
  pilulaMarcada: { backgroundColor: colors.black },
  pilulaTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pilulaTextoMarcado: { color: colors.white },
  descricao: { height: 52, borderRadius: 20, paddingHorizontal: 16, backgroundColor: colors.surface, fontFamily: fontFamily.medium, fontSize: 14, color: colors.black },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
})
