import { CaixaFoto } from '../../src/components/CaixaFoto'
import { PILULA, Pilulas, RotuloCampo } from '../../src/components/Design'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../src/auth/AuthProvider'
import { Tocavel } from '../../src/components/Animacoes'
import { BotaoPrimario } from '../../src/components/BotaoPrimario'
import { Campo } from '../../src/components/Campo'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import {
  apagarDespesa,
  carregarDespesa,
  CATEGORIAS,
  enviarRecibo,
  reais,
  salvarDespesa,
  urlRecibo,
  type Categoria,
  type Despesa,
} from '../../src/despesas/despesas'
import { mensagemDeErro } from '../../src/lib/cacheOffline'
import { escolherFoto, type AtivoFoto } from '../../src/pets/CampoFoto'
import { usePets } from '../../src/pets/PetsProvider'
import { dataParaExibicao, dataParaIso, hojeComoCampo } from '../../src/saude/types'
import { colors } from '../../src/theme/colors'
import { fontFamily } from '../../src/theme/typography'
import { textoDeErro } from '../../src/lib/erros'

/** Só dígitos -> centavos: "1990" = R$ 19,90 (o teclado numérico vai preenchendo). */
function centavosDe(texto: string): number {
  return Number(texto.replace(/\D/g, '').slice(0, 9) || '0')
}

/**
 * Nova despesa (protótipo NovaDespesa): categoria, valor, data, pet (ou
 * todos), anotação e foto do recibo opcional. Com ?id= edita e permite apagar.
 */
export default function TelaNovaDespesa() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const { user } = useAuth()
  const { pets, petAtivo } = usePets()
  const [categoria, setCategoria] = useState<Categoria>('racao')
  const [centavos, setCentavos] = useState(0)
  const [data, setData] = useState(hojeComoCampo())
  const [petId, setPetId] = useState<string | null>(pets.length > 1 ? null : (petAtivo?.id ?? null))
  const [anotacao, setAnotacao] = useState('')
  const [recibo, setRecibo] = useState<AtivoFoto | null>(null)
  const [reciboSalvo, setReciboSalvo] = useState<{ path: string; url: string | null } | null>(null)
  const [original, setOriginal] = useState<Despesa | null>(null)
  const [carregando, setCarregando] = useState(Boolean(id))
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!id) return
    carregarDespesa(id)
      .then(async (d) => {
        if (!d) return
        setOriginal(d)
        setCategoria(d.categoria)
        setCentavos(d.valor_centavos)
        setData(dataParaExibicao(d.data))
        setPetId(d.pet_id)
        setAnotacao(d.anotacao ?? '')
        if (d.recibo_path) setReciboSalvo({ path: d.recibo_path, url: await urlRecibo(d.recibo_path) })
      })
      .catch(() => undefined)
      .finally(() => setCarregando(false))
  }, [id])

  function pedirRecibo() {
    const escolher = (origem: 'galeria' | 'camera') => () => {
      escolherFoto(origem, false).then((foto) => foto && setRecibo(foto))
    }
    Alert.alert('Foto do recibo', 'Fica guardada só na sua conta.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Galeria', onPress: escolher('galeria') },
      { text: 'Câmera', onPress: escolher('camera') },
    ])
  }

  async function salvar() {
    if (!user) return
    const dataIso = dataParaIso(data)
    if (!dataIso) {
      Alert.alert('Falta a data', 'Informe a data da despesa (DD/MM/AAAA).')
      return
    }
    if (centavos <= 0) {
      Alert.alert('Falta o valor', 'Quanto foi a despesa?')
      return
    }
    setSalvando(true)
    try {
      let caminho = reciboSalvo?.path ?? null
      if (recibo) caminho = await enviarRecibo(user.id, recibo.uri, recibo.mimeType)
      await salvarDespesa(id ?? null, {
        categoria,
        valor_centavos: centavos,
        data: dataIso,
        pet_id: petId,
        anotacao: anotacao.trim() || null,
        recibo_path: caminho,
      })
      router.back()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  function apagar() {
    if (!original) return
    Alert.alert('Apagar esta despesa?', `${reais(original.valor_centavos)} em ${dataParaExibicao(original.data)}.`, [
      { text: 'Manter', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => apagarDespesa(original).then(() => router.back(), (e) => Alert.alert('Não deu para apagar', String(e))),
      },
    ])
  }

  if (carregando) {
    return (
      <View style={[estilos.tela, estilos.centro]}>
        <ActivityIndicator color={colors.primaryDeep} />
      </View>
    )
  }

  const fotoMostrada = recibo?.uri ?? reciboSalvo?.url ?? null

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda icone="carteira" subtitulo="Despesas" titulo={id ? 'Editar despesa' : 'Nova despesa'} />
      <ScrollView style={estilos.flex} contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>


        <Campo
            rotulo="Valor"
            value={centavos ? reais(centavos) : ''}
            onChangeText={(t) => setCentavos(centavosDe(t))}
            placeholder="R$ 0,00"
            keyboardType="number-pad"
        />
        <Pilulas rotulo="Categoria" opcoes={CATEGORIAS.map((c) => ({ valor: c.valor, texto: c.rotulo }))} valor={categoria} onMudar={setCategoria} />

        <Campo rotulo="Data" mascara="data" placeholder="DD/MM/AAAA" value={data} onChangeText={setData} maxLength={10} />

        <View style={estilos.campoPets}>
          <RotuloCampo texto="Pet" />
          <View style={estilos.chips}>
            {pets.length > 1 ? (
              <Tocavel accessibilityRole="radio" accessibilityState={{ selected: petId === null }} onPress={() => setPetId(null)} style={[estilos.chipPet, petId === null && estilos.chipPetAtivo]}>
                <Text style={[estilos.chipTexto, petId === null && estilos.chipTextoAtivo]}>Todos</Text>
              </Tocavel>
            ) : null}
            {pets.map((p) => (
              <Tocavel key={p.id} accessibilityRole="radio" accessibilityState={{ selected: petId === p.id }} onPress={() => setPetId(p.id)} style={[estilos.chipPet, petId === p.id && estilos.chipPetAtivo]}>
                <Text style={[estilos.chipTexto, petId === p.id && estilos.chipTextoAtivo]}>{p.nome}</Text>
              </Tocavel>
            ))}
          </View>
        </View>

        <Campo rotulo="Anotação" placeholder="Ex.: ração adulto 10 kg" value={anotacao} onChangeText={setAnotacao} maxLength={200} />

        <CaixaFoto titulo="Foto do recibo" uri={fotoMostrada} onPress={pedirRecibo} />
        {original ? (
          <Tocavel accessibilityRole="button" onPress={apagar} style={estilos.apagar}>
            <Text style={estilos.apagarTexto}>Apagar despesa</Text>
          </Tocavel>
        ) : null}
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Salvar despesa" carregando={salvando} onPress={salvar} />
      </View>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  centro: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipTexto: PILULA.texto,
  chipTextoAtivo: PILULA.textoAtivo,
  campoPets: { gap: 8 },
  chipPet: PILULA.base,
  chipPetAtivo: PILULA.ativa,
  apagar: { alignSelf: 'flex-start', paddingVertical: 8 },
  apagarTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: '#B3173A' },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
})
