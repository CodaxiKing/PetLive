import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { Campo } from '../../../../src/components/Campo'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { apagarAlimento, carregarAlimentacao, definirEstoque, salvarAlimento } from '../../../../src/alimentacao/dados'
import { ALIMENTO_VAZIO, TIPOS_ALIMENTO, montarAlimento, type AlimentoForm, type TipoAlimento } from '../../../../src/alimentacao/regras'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { isoLocal } from '../../../../src/saude/diarioRegras'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

/** Cadastro e edição de ração ou alimento: marca, tipo, composição e embalagem. */
export default function TelaAlimento() {
  const { id, alimento: alimentoId } = useLocalSearchParams<{ id: string; alimento?: string }>()
  const { pets } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null

  const [form, setForm] = useState<AlimentoForm>(ALIMENTO_VAZIO)
  const [pronto, setPronto] = useState(!alimentoId)
  const [noPlano, setNoPlano] = useState(0)
  const [salvando, setSalvando] = useState(false)
  const [embalagemSalva, setEmbalagemSalva] = useState<number | null>(null)
  const mudar = (parte: Partial<AlimentoForm>) => setForm((f) => ({ ...f, ...parte }))

  useFocusEffect(
    useCallback(() => {
      if (!id || !alimentoId || pronto) return
      carregarAlimentacao(id, isoLocal(new Date())).then(
        (d) => {
          const a = d.alimentos.find((x) => x.id === alimentoId)
          if (!a) return router.back()
          setForm({
            nome: a.nome,
            marca: a.marca ?? '',
            tipo: TIPOS_ALIMENTO.some((t) => t.valor === a.tipo) ? (a.tipo as TipoAlimento) : null,
            composicao: a.composicao ?? '',
            embalagem: a.embalagem_g ? String(a.embalagem_g / 1000).replace('.', ',') : '',
            estoque: a.estoque_g != null ? String(a.estoque_g / 1000).replace('.', ',') : '',
          })
          setEmbalagemSalva(a.embalagem_g)
          setNoPlano(d.plano.filter((r) => r.alimento_id === a.id).length)
          setPronto(true)
        },
        (e) => {
          Alert.alert('Não deu para abrir', mensagemDeErro(textoDeErro(e)))
          router.back()
        },
      )
    }, [id, alimentoId, pronto]),
  )

  async function salvar() {
    if (!pet) return
    const r = montarAlimento(form)
    if ('erro' in r) return Alert.alert('Confira o cadastro', r.erro)
    setSalvando(true)
    try {
      await salvarAlimento(pet.id, r.alimento, alimentoId)
      router.back()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  /** Embalagem nova aberta: o estoque volta ao tamanho da embalagem cadastrada. */
  function abrirEmbalagem() {
    if (!alimentoId || !embalagemSalva) return
    const kg = String(embalagemSalva / 1000).replace('.', ',')
    Alert.alert('Abriu uma embalagem nova?', `O estoque passa a ser ${kg} kg. O que restava da embalagem anterior não é somado.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sim, abri',
        onPress: () => {
          definirEstoque(alimentoId, embalagemSalva).then(() => mudar({ estoque: kg }), (e) => Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e))))
        },
      },
    ])
  }

  function apagar() {
    if (!alimentoId) return
    const aviso = noPlano > 0 ? `${noPlano === 1 ? 'A refeição do plano que usa' : `As ${noPlano} refeições do plano que usam`} este alimento também ${noPlano === 1 ? 'sai' : 'saem'}. ` : ''
    Alert.alert(`Apagar "${form.nome}"?`, `${aviso}O histórico do que já foi servido continua guardado.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => {
          apagarAlimento(alimentoId).then(() => router.back(), (e) => Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e))))
        },
      },
    ])
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <HeroiOnda titulo={alimentoId ? 'Editar alimento' : 'Ração ou alimento'} subtitulo={pet?.nome} />
        {!pronto ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : (
          <View style={estilos.corpo}>
            <Campo rotulo="Nome" variante="amarelo" placeholder="Ex.: Ração Adulto Porte Pequeno" value={form.nome} onChangeText={(nome) => mudar({ nome })} maxLength={80} />
            <Campo rotulo="Marca (opcional)" placeholder="Ex.: marca da embalagem" value={form.marca} onChangeText={(marca) => mudar({ marca })} maxLength={60} />

            <Text style={estilos.secao}>Tipo</Text>
            <View style={estilos.pills} accessibilityRole="radiogroup">
              {TIPOS_ALIMENTO.map((t) => (
                <Pressable key={t.valor} accessibilityRole="radio" accessibilityState={{ checked: form.tipo === t.valor }} onPress={() => mudar({ tipo: t.valor })} style={[estilos.pill, form.tipo === t.valor && estilos.pillAtiva]}>
                  <Text style={[estilos.pillTexto, form.tipo === t.valor && estilos.pillTextoAtivo]}>{t.rotulo}</Text>
                </Pressable>
              ))}
            </View>

            <Campo
              rotulo="Composição (opcional)"
              placeholder="Ingredientes principais, como aparecem na embalagem"
              value={form.composicao}
              onChangeText={(composicao) => mudar({ composicao })}
              maxLength={600}
              multiline
            />
            <Campo rotulo="Peso da embalagem em kg (opcional)" placeholder="Ex.: 10,1" keyboardType="decimal-pad" value={form.embalagem} onChangeText={(embalagem) => mudar({ embalagem })} maxLength={6} />
            <Campo rotulo="Quanto tem em casa, em kg (opcional)" placeholder="Ex.: 3,5" keyboardType="decimal-pad" value={form.estoque} onChangeText={(estoque) => mudar({ estoque })} maxLength={6} />
            <Text style={estilos.sub}>Com o estoque informado, cada refeição em gramas marcada como servida desconta daqui, e a tela de Alimentação mostra para quantos dias ainda dá.</Text>
            {alimentoId && embalagemSalva ? (
              <Pressable accessibilityRole="button" onPress={abrirEmbalagem} hitSlop={8} style={estilos.apagar}>
                <Text style={estilos.acao}>Abri uma embalagem nova</Text>
              </Pressable>
            ) : null}

            <BotaoPrimario titulo={alimentoId ? 'Salvar' : 'Cadastrar'} carregando={salvando} onPress={salvar} />
            {alimentoId ? (
              <Pressable accessibilityRole="button" onPress={apagar} hitSlop={8} style={estilos.apagar}>
                <Text style={estilos.apagarTexto}>Apagar este alimento</Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingBottom: 48 },
  centro: { paddingVertical: 48, alignItems: 'center' },
  corpo: { paddingHorizontal: 24, gap: 12 },
  secao: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black, marginTop: 4 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 16, backgroundColor: colors.white },
  pillAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  pillTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pillTextoAtivo: { color: colors.white },
  apagar: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  acao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  apagarTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.danger },
})
