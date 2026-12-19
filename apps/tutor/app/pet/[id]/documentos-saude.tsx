import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import * as DocumentPicker from 'expo-document-picker'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { Campo } from '../../../src/components/Campo'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { escolherFoto } from '../../../src/pets/CampoFoto'
import { usePets } from '../../../src/pets/PetsProvider'
import { useAuth } from '../../../src/auth/AuthProvider'
import { supabase } from '../../../src/lib/supabase'
import {
  EXEMPLOS_DOCUMENTO,
  ROTULOS_DOCUMENTO,
  apagarDocumentoSaude,
  ehPdf,
  carregarDocumentosSaude,
  enviarDocumentoSaude,
  salvarDocumentoSaude,
  urlDocumentoSaude,
  type DocumentoSaude,
  type TipoDocumentoSaude,
} from '../../../src/saude/documentos'
import { hojeComoCampo, dataParaIso, dataParaExibicao } from '../../../src/saude/types'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'
import { FotografarCartao } from '../../../src/saude/FotografarCartao'
import { textoDeErro } from '../../../src/lib/erros'

const ROTULOS = ROTULOS_DOCUMENTO

export default function DocumentosSaude() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { user } = useAuth()
  const { pets } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null
  const [documentos, setDocumentos] = useState<DocumentoSaude[]>([])
  const [carregando, setCarregando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [tipo, setTipo] = useState<TipoDocumentoSaude>('cartao_vacina')
  const [titulo, setTitulo] = useState('')
  const [data, setData] = useState(hojeComoCampo())

  const recarregar = useCallback(() => {
    if (!id) return
    let ativo = true
    setCarregando(true)
    carregarDocumentosSaude(id).then(
      (lista) => ativo && setDocumentos(lista),
      () => ativo && Alert.alert('Não foi possível carregar', 'Confira sua conexão e tente novamente.'),
    ).finally(() => ativo && setCarregando(false))
    return () => { ativo = false }
  }, [id])

  useFocusEffect(recarregar)

  const escolherPdf = async (): Promise<{ uri: string; mimeType?: string; nome?: string } | null> => {
    const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false })
    const arquivo = r.canceled ? null : r.assets?.[0]
    return arquivo ? { uri: arquivo.uri, mimeType: arquivo.mimeType ?? 'application/pdf', nome: arquivo.name } : null
  }

  const adicionar = async (origem: 'galeria' | 'camera' | 'pdf') => {
    if (!id || !user?.id) return
    const iso = dataParaIso(data)
    if (!iso) {
      Alert.alert('Confira a data', 'Informe uma data válida no formato DD/MM/AAAA.')
      return
    }
    let imagem: { uri: string; mimeType?: string; nome?: string } | null = null
    try {
      imagem = origem === 'pdf' ? await escolherPdf() : await escolherFoto(origem, false)
    } catch {
      Alert.alert('Não foi possível abrir', 'Tente escolher o arquivo de novo.')
      return
    }
    if (!imagem) return
    const nome = titulo.trim() || ROTULOS[tipo]
    setEnviando(true)
    let caminho: string | null = null
    try {
      caminho = await enviarDocumentoSaude(user.id, id, imagem.uri, imagem.mimeType, imagem.nome)
      await salvarDocumentoSaude({
        pet_id: id,
        tutor_id: user.id,
        tipo,
        titulo: nome,
        realizado_em: iso,
        arquivo_path: caminho,
      })
      setTitulo('')
      setData(hojeComoCampo())
      recarregar()
    } catch (erro) {
      if (caminho) await supabase.storage.from('anexos').remove([caminho])
      Alert.alert('Não foi possível salvar', textoDeErro(erro, 'Tente novamente.'))
    } finally {
      setEnviando(false)
    }
  }

  const perguntarImagem = () => Alert.alert('Adicionar documento', 'Escolha de onde vem o arquivo.', [
    { text: 'Arquivo PDF', onPress: () => { void adicionar('pdf') } },
    { text: 'Galeria', onPress: () => { void adicionar('galeria') } },
    { text: 'Câmera', onPress: () => { void adicionar('camera') } },
    { text: 'Cancelar', style: 'cancel' },
  ])

  const abrir = async (doc: DocumentoSaude) => {
    try {
      const url = await urlDocumentoSaude(doc.arquivo_path)
      await Linking.openURL(url)
    } catch (erro) {
      Alert.alert('Não foi possível abrir', textoDeErro(erro, 'Tente novamente.'))
    }
  }

  const remover = (doc: DocumentoSaude) => Alert.alert('Remover documento?', `“${doc.titulo}” será apagado.`, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Remover', style: 'destructive', onPress: async () => {
      try {
        await apagarDocumentoSaude(doc)
        setDocumentos((lista) => lista.filter((item) => item.id !== doc.id))
      } catch (erro) {
        Alert.alert('Não foi possível remover', textoDeErro(erro, 'Tente novamente.'))
      }
    } },
  ])

  return (
    <View style={estilos.tela}>
      <HeroiOnda titulo="Documentos de saúde" subtitulo={pet?.nome ?? 'Pet'} altura={210} />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled">
        <Text style={estilos.ajuda}>Guarde fotos ou PDFs do cartão de vacina, de exames, receitas, laudos e certificados. Os arquivos ficam privados e só você pode acessá-los.</Text>
        <Text style={estilos.rotulo}>Tipo de documento</Text>
        <View style={estilos.tipos}>
          {(Object.keys(ROTULOS) as TipoDocumentoSaude[]).map((opcao) => (
            <Pressable key={opcao} accessibilityRole="radio" accessibilityState={{ selected: tipo === opcao }} onPress={() => setTipo(opcao)} style={[estilos.tipo, tipo === opcao && estilos.tipoAtivo]}>
              <Text style={[estilos.tipoTexto, tipo === opcao && estilos.tipoTextoAtivo]}>{ROTULOS[opcao]}</Text>
            </Pressable>
          ))}
        </View>
        <Campo rotulo="Nome (opcional)" placeholder={EXEMPLOS_DOCUMENTO[tipo]} value={titulo} onChangeText={setTitulo} />
        <Campo rotulo="Data do documento" mascara="data" placeholder="dd/mm/aaaa" value={data} onChangeText={setData} />
        <BotaoPrimario titulo="Adicionar foto ou PDF" icone={<Text style={estilos.mais}>＋</Text>} onPress={perguntarImagem} carregando={enviando} />
        {tipo === 'cartao_vacina' && user && pet?.tutor_id === user.id ? <FotografarCartao key={`${user.id}:${id}`} tutorId={user.id} petId={id} titulo={titulo} data={data} onSalvo={() => { setTitulo(''); setData(hojeComoCampo()); recarregar(); }} /> : null}

        <Text style={estilos.secao}>Salvos</Text>
        {carregando ? <ActivityIndicator color={colors.primaryDeep} /> : documentos.length === 0 ? (
          <Text style={estilos.vazio}>Nenhum documento salvo para {pet?.nome ?? 'este pet'}.</Text>
        ) : documentos.map((doc) => (
          <View key={doc.id} style={estilos.documento}>
            <Pressable accessibilityRole="button" onPress={() => { void abrir(doc) }} style={estilos.detalhe}>
              <Text style={estilos.categoria}>{ROTULOS[doc.tipo] ?? 'Documento'}{ehPdf(doc.arquivo_path) ? ' · PDF' : ''}</Text>
              <Text style={estilos.titulo}>{doc.titulo}</Text>
              <Text style={estilos.data}>{dataParaExibicao(doc.realizado_em)} · Toque para abrir</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remover ${doc.titulo}`} onPress={() => remover(doc)} hitSlop={10}>
              <Text style={estilos.remover}>Remover</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Voltar ao pet" onPress={() => router.back()} />
      </View>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { padding: 24, paddingBottom: 120, gap: 12 },
  ajuda: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21, color: colors.textMuted },
  rotulo: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black, marginTop: 4 },
  tipos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tipo: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  tipoAtivo: { borderColor: colors.black, backgroundColor: colors.black },
  tipoTexto: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.black },
  tipoTextoAtivo: { color: colors.white },
  mais: { fontSize: 20, color: colors.black },
  secao: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black, marginTop: 12 },
  vazio: { fontFamily: fontFamily.regular, fontSize: 14, color: colors.textMuted },
  documento: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: 22, padding: 16 },
  detalhe: { flex: 1, gap: 3 },
  categoria: { fontFamily: fontFamily.bold, fontSize: 11, color: colors.premiumText, textTransform: 'uppercase' },
  titulo: { fontFamily: fontFamily.semiBold, fontSize: 15, color: colors.black },
  data: { fontFamily: fontFamily.regular, fontSize: 12, color: colors.textMuted },
  remover: { fontFamily: fontFamily.semiBold, fontSize: 12, color: colors.danger },
  rodape: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 28, backgroundColor: colors.background },
})
