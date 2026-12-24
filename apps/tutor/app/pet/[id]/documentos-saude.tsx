import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import * as DocumentPicker from 'expo-document-picker'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Campo } from '../../../src/components/Campo'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { alturaRodape, Apoio, Aviso, Linha, Lista, RodapeFixo, SecaoRotulo, PILULA } from '../../../src/components/Design'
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
import { FotografarCartao } from '../../../src/saude/FotografarCartao'
import { textoDeErro } from '../../../src/lib/erros'
import { irParaPremium } from '../../../src/premium/convite'
import { documentosRestantes } from '../../../src/premium/limites'
import { useLimitesPlano } from '../../../src/premium/useLimitesPlano'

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
  // Filtro da lista de salvos: null mostra todos.
  const [filtro, setFiltro] = useState<TipoDocumentoSaude | null>(null)

  const quota = documentosRestantes(useLimitesPlano()?.dados)
  // Quantos entraram ou saíram desde a última leitura da quota.
  const [diferenca, setDiferenca] = useState(0)
  const restantes = quota === null ? null : Math.max(0, quota - diferenca)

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
  useFocusEffect(useCallback(() => setDiferenca(0), []))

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
      setDiferenca((n) => n + 1)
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
        setDiferenca((n) => n - 1)
      } catch (erro) {
        Alert.alert('Não foi possível remover', textoDeErro(erro, 'Tente novamente.'))
      }
    } },
  ])

  const tiposSalvos = (Object.keys(ROTULOS) as TipoDocumentoSaude[]).filter((t) => documentos.some((d) => d.tipo === t))
  const mostrados = filtro ? documentos.filter((d) => d.tipo === filtro) : documentos

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="documento" titulo="Exames e documentos" subtitulo={pet?.nome ?? 'Pet'} />
      <ScrollView contentContainerStyle={[estilos.conteudo, { paddingBottom: alturaRodape() + 12 }]} keyboardShouldPersistTaps="handled">
        {tiposSalvos.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.tipos}>
            {[null, ...tiposSalvos].map((opcao) => (
              <Pressable key={opcao ?? 'todos'} accessibilityRole="radio" accessibilityState={{ selected: filtro === opcao }} onPress={() => setFiltro(opcao)} style={[estilos.tipo, filtro === opcao && estilos.tipoAtivo]}>
                <Text style={[estilos.tipoTexto, filtro === opcao && estilos.tipoTextoAtivo]}>{opcao ? ROTULOS[opcao] : 'Todos'}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {carregando ? <ActivityIndicator color={colors.primaryDeep} /> : (
          <Lista>
            {mostrados.length === 0 ? <Linha titulo={`Nenhum documento salvo para ${pet?.nome ?? 'este pet'}`} sub="Adicione fotos ou PDFs abaixo." /> : null}
            {mostrados.map((doc) => (
              <Pressable key={doc.id} accessibilityHint="Segure para remover" onLongPress={() => remover(doc)}>
                <Linha
                  titulo={doc.titulo}
                  sub={`${ROTULOS[doc.tipo] ?? 'Documento'} · ${dataParaExibicao(doc.realizado_em)} · ${ehPdf(doc.arquivo_path) ? 'PDF' : 'Foto'}`}
                  icone={ehPdf(doc.arquivo_path) ? 'documento' : 'camera'}
                  tom="saude"
                  rotuloAcessivel={`Abrir ${doc.titulo}`}
                  onPress={() => { void abrir(doc) }}
                />
              </Pressable>
            ))}
          </Lista>
        )}

        <SecaoRotulo texto="Novo documento" />
        <View style={estilos.tiposQuebra}>
          {(Object.keys(ROTULOS) as TipoDocumentoSaude[]).map((opcao) => (
            <Pressable key={opcao} accessibilityRole="radio" accessibilityState={{ selected: tipo === opcao }} onPress={() => setTipo(opcao)} style={[estilos.tipo, tipo === opcao && estilos.tipoAtivo]}>
              <Text style={[estilos.tipoTexto, tipo === opcao && estilos.tipoTextoAtivo]}>{ROTULOS[opcao]}</Text>
            </Pressable>
          ))}
        </View>
        <Campo rotulo="Nome (opcional)" placeholder={EXEMPLOS_DOCUMENTO[tipo]} value={titulo} onChangeText={setTitulo} />
        <Campo rotulo="Data do documento" mascara="data" placeholder="dd/mm/aaaa" value={data} onChangeText={setData} />
        {restantes !== 0 && tipo === 'cartao_vacina' && user && pet?.tutor_id === user.id ? <FotografarCartao key={`${user.id}:${id}`} tutorId={user.id} petId={id} titulo={titulo} data={data} onSalvo={() => { setDiferenca((n) => n + 1); setTitulo(''); setData(hojeComoCampo()); recarregar(); }} /> : null}
        {restantes !== null ? (
          <Aviso
            tom="roxo"
            titulo={restantes === 0 ? 'Você chegou ao limite do plano grátis' : `Cabem mais ${restantes} no plano grátis`}
            sub="Os documentos já salvos continuam disponíveis. No Premium não há limite."
          />
        ) : null}
        <Apoio texto="Cartão de vacina, exames, receitas, laudos e certificados. Os arquivos ficam privados e só você pode acessá-los. Segure um documento para remover." />
      </ScrollView>
      <RodapeFixo titulo={restantes === 0 ? 'Guardar mais com o Premium' : 'Adicionar foto ou PDF'} onPress={restantes === 0 ? () => irParaPremium('documentos') : perguntarImagem} carregando={enviando} />
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, gap: 12 },
  tipos: { gap: 8 },
  tiposQuebra: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tipo: PILULA.base,
  tipoAtivo: PILULA.ativa,
  tipoTexto: PILULA.texto,
  tipoTextoAtivo: PILULA.textoAtivo,
})
