import { useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { Campo } from '../../../../src/components/Campo'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { Icone } from '../../../../src/components/Icone'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { dataParaIso } from '../../../../src/pets/types'
import { carregarCatalogo, carregarCondicoes, criarCondicao } from '../../../../src/saude/condicoes'
import { AVISO_CONDICAO, CATALOGO_EMBUTIDO, type Condicao } from '../../../../src/saude/condicoesCatalogo'
import { LIMITE_OBSERVACAO_CONDICAO } from '../../../../src/saude/condicoesRegras'
import { isoLocal } from '../../../../src/saude/diarioRegras'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

/**
 * Nova condição em acompanhamento: o tutor escolhe no catálogo a condição
 * que o veterinário diagnosticou e, se quiser, informa quando e por quem.
 */
export default function NovaCondicao() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null

  const [catalogo, setCatalogo] = useState<Condicao[]>(CATALOGO_EMBUTIDO)
  const [emUso, setEmUso] = useState<Set<string>>(new Set())
  const [tipo, setTipo] = useState<string | null>(null)
  const [data, setData] = useState('')
  const [veterinario, setVeterinario] = useState('')
  const [observacao, setObservacao] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!id) return
    let vivo = true
    carregarCatalogo().then((c) => vivo && setCatalogo(c))
    // Sem internet a lista fica toda disponível; o banco recusa a repetida.
    carregarCondicoes(id).then((lista) => vivo && setEmUso(new Set(lista.filter((c) => c.ativa).map((c) => c.tipo))), () => undefined)
    return () => {
      vivo = false
    }
  }, [id])

  if (!pet) return <View style={estilos.tela} />

  async function salvar() {
    if (!pet) return
    if (!tipo) return Alert.alert('Escolha a condição', 'Toque na condição que o veterinário diagnosticou.')
    let diagnosticada: string | null = null
    if (data.trim()) {
      diagnosticada = dataParaIso(data)
      if (!diagnosticada) return Alert.alert('Data inválida', 'Use o formato DD/MM/AAAA ou deixe em branco.')
      if (diagnosticada > isoLocal(new Date())) return Alert.alert('Data inválida', 'A data do diagnóstico não pode estar no futuro.')
    }
    setSalvando(true)
    try {
      const condicaoId = await criarCondicao(pet.id, {
        tipo,
        diagnosticada_em: diagnosticada,
        veterinario: veterinario.trim() || null,
        observacao: observacao.trim() || null,
      })
      router.replace({ pathname: '/pet/[id]/saude/[condicao]', params: { id: pet.id, condicao: condicaoId } })
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda icone="coracao" subtitulo={pet.nome} titulo="Nova condição" />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={estilos.intro}>Qual condição o veterinário diagnosticou?</Text>

        <View style={estilos.lista} accessibilityRole="radiogroup">
          {catalogo.map((c, i) => {
            const jaTem = emUso.has(c.tipo)
            const marcada = tipo === c.tipo
            return (
              <Pressable
                key={c.tipo}
                accessibilityRole="radio"
                accessibilityState={{ checked: marcada, disabled: jaTem }}
                accessibilityLabel={`${c.nome}. ${jaTem ? 'Já em acompanhamento' : c.descricao}`}
                disabled={jaTem}
                onPress={() => setTipo(c.tipo)}
                style={({ pressed }) => [estilos.item, i > 0 && estilos.divisoria, pressed && { opacity: 0.7 }]}
              >
                <View style={[estilos.marca, marcada && estilos.marcaAtiva]}>{marcada ? <Icone nome="check" size={14} cor={colors.white} espessura={2.6} /> : null}</View>
                <View style={estilos.flex}>
                  <Text style={[estilos.itemNome, jaTem && estilos.apagado]}>{c.nome}</Text>
                  <Text style={estilos.itemSub}>{jaTem ? 'Já em acompanhamento' : c.descricao}</Text>
                </View>
              </Pressable>
            )
          })}
        </View>

        <Campo rotulo="Data do diagnóstico (opcional)" variante="rosa" mascara="data" placeholder="DD/MM/AAAA" keyboardType="number-pad" value={data} onChangeText={setData} />
        <Campo rotulo="Veterinário que acompanha (opcional)" placeholder="Ex.: Dra. Ana" value={veterinario} onChangeText={setVeterinario} maxLength={80} />
        <TextInput
          value={observacao}
          onChangeText={setObservacao}
          placeholder="Orientações do veterinário (opcional)"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Orientações do veterinário"
          multiline
          maxLength={LIMITE_OBSERVACAO_CONDICAO}
          style={estilos.observacao}
        />

        <Text style={estilos.aviso}>{AVISO_CONDICAO}</Text>
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Começar o acompanhamento" carregando={salvando} onPress={salvar} />
      </View>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  intro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted },
  lista: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 56 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  marca: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  marcaAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  itemNome: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  itemSub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  apagado: { color: colors.textMuted },
  observacao: { backgroundColor: colors.surface, borderRadius: 22, padding: 16, minHeight: 90, textAlignVertical: 'top', fontFamily: fontFamily.medium, fontSize: 14, color: colors.black },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
})
