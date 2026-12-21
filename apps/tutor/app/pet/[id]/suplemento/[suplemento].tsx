import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../../src/auth/AuthProvider'
import { AvisoOffline } from '../../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { Campo } from '../../../../src/components/Campo'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { reais, salvarDespesa } from '../../../../src/despesas/despesas'
import { carregarCuidadores, nomeAutor, type Cuidadores } from '../../../../src/guarda/guarda'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { dataParaExibicao, dataParaIso } from '../../../../src/pets/types'
import { useLimitesPlano } from '../../../../src/premium/useLimitesPlano'
import { hojeIso } from '../../../../src/remedios/doses'
import { AVISO_OBSERVACAO, TIPOS_OBSERVACAO, montarObservacao, resumoObservacoes, rotuloObservacao, type ObservacaoSuplemento, type TipoObservacao } from '../../../../src/remedios/suplementoObs'
import { custoMensalCentavos } from '../../../../src/remedios/suplementos'
import { apagarObservacao, carregarObservacoes, carregarSuplemento, criarObservacao } from '../../../../src/remedios/suplementosDados'
import type { Remedio } from '../../../../src/remedios/types'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

/**
 * Um suplemento de perto: o que o tutor percebeu (resultados e efeitos
 * adversos), o custo por mês e o lançamento da compra em Despesas.
 */
export default function TelaSuplemento() {
  const { id, suplemento: suplementoId } = useLocalSearchParams<{ id: string; suplemento: string }>()
  const { user } = useAuth()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [suplemento, setSuplemento] = useState<Remedio | null>(null)
  const [lista, setLista] = useState<ObservacaoSuplemento[] | null>(null)
  const [cuidadores, setCuidadores] = useState<Cuidadores | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [tipo, setTipo] = useState<TipoObservacao | null>(null)
  const [texto, setTexto] = useState('')
  const [data, setData] = useState(dataParaExibicao(hojeIso()))
  const [salvando, setSalvando] = useState(false)
  const [lancando, setLancando] = useState(false)

  const carregar = useCallback(async () => {
    if (!suplementoId) return
    try {
      const [s, obs] = await Promise.all([carregarSuplemento(suplementoId), carregarObservacoes(suplementoId)])
      if (!s) return router.back()
      setSuplemento(s)
      setLista(obs)
      setErro(null)
    } catch (e) {
      setErro(mensagemDeErro(textoDeErro(e)))
    }
  }, [suplementoId])

  useFocusEffect(
    useCallback(() => {
      carregar()
      if (id) carregarCuidadores(id).then(setCuidadores, () => undefined)
    }, [carregar, id]),
  )

  async function adicionar() {
    if (!suplemento) return
    const r = montarObservacao(tipo, texto, dataParaIso(data), hojeIso())
    if ('erro' in r) return Alert.alert('Confira a anotação', r.erro)
    setSalvando(true)
    try {
      await criarObservacao(suplemento, r.observacao)
      setTipo(null)
      setTexto('')
      setData(dataParaExibicao(hojeIso()))
      await carregar()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  function apagar(o: ObservacaoSuplemento) {
    if (somenteLeitura) return
    Alert.alert('Apagar esta anotação?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => {
          apagarObservacao(o.id).then(carregar, (e) => Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e))))
        },
      },
    ])
  }

  const preco = suplemento?.custo_centavos ?? null
  const mensal = suplemento ? custoMensalCentavos(suplemento) : null
  // Despesas são privadas de quem é titular do pet.
  const podeLancar = !somenteLeitura && preco != null && preco > 0 && pet != null && pet.tutor_id === user?.id

  function lancar() {
    if (!suplemento || !pet || preco == null) return
    Alert.alert('Lançar em Despesas?', `Uma embalagem de ${suplemento.nome}, ${reais(preco)}, com a data de hoje, na categoria Remédios. Use quando comprar uma embalagem.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Lançar',
        onPress: async () => {
          setLancando(true)
          try {
            await salvarDespesa(null, { pet_id: pet.id, categoria: 'suplementos', valor_centavos: preco, data: hojeIso(), anotacao: `Suplemento: ${suplemento.nome}`.slice(0, 200), recibo_path: null })
            Alert.alert('Lançado', 'A compra está em Despesas.')
          } catch (e) {
            Alert.alert('Não deu para lançar', mensagemDeErro(textoDeErro(e)))
          } finally {
            setLancando(false)
          }
        },
      },
    ])
  }

  const compartilhado = (cuidadores?.pessoas.length ?? 0) > 0

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <HeroiOnda titulo={suplemento?.nome ?? 'Suplemento'} subtitulo={pet?.nome} />
        <View style={estilos.corpo}>
          <AvisoOffline />
          {lista == null && !erro ? <ActivityIndicator color={colors.primaryDeep} style={estilos.centro} /> : null}
          {erro && lista == null ? <Text style={estilos.erro}>{erro}</Text> : null}

          {suplemento && lista ? (
            <>
              <View style={estilos.bloco}>
                <Text style={estilos.secao}>Custo</Text>
                {preco == null ? <Text style={estilos.sub}>Sem preço cadastrado para a embalagem.</Text> : <Text style={estilos.linha}>Embalagem: {reais(preco)}</Text>}
                {mensal != null ? <Text style={estilos.linha}>Cerca de {reais(mensal)} por mês, no ritmo atual das doses</Text> : null}
                {podeLancar ? (
                  <Pressable accessibilityRole="button" disabled={lancando} onPress={lancar} style={estilos.acaoLinha}>
                    {lancando ? <ActivityIndicator size="small" color={colors.primaryDeep} /> : <Text style={estilos.acao}>Lançar uma compra em Despesas</Text>}
                  </Pressable>
                ) : null}
              </View>

              <Text style={estilos.secao}>O que você percebeu</Text>
              {lista.length === 0 ? <Text style={estilos.sub}>Nenhuma anotação ainda. Registre melhoras ou reações para contar ao veterinário.</Text> : <Text style={estilos.sub}>{resumoObservacoes(lista)}</Text>}
              {lista.map((o) => (
                <Pressable key={o.id} accessibilityRole="button" accessibilityHint={somenteLeitura ? undefined : 'Segure para apagar'} onLongPress={() => apagar(o)} style={[estilos.bloco, o.tipo === 'efeito_adverso' && estilos.adverso]}>
                  <Text style={estilos.obsTipo}>
                    {rotuloObservacao(o.tipo)} · {dataParaExibicao(o.data)}
                    {compartilhado && o.criado_por ? ` · ${nomeAutor(o.criado_por, user?.id, cuidadores)}` : ''}
                  </Text>
                  <Text style={estilos.linha}>{o.texto}</Text>
                </Pressable>
              ))}

              {somenteLeitura ? null : (
                <>
                  <Text style={estilos.secao}>Nova anotação</Text>
                  <View style={estilos.pills} accessibilityRole="radiogroup">
                    {TIPOS_OBSERVACAO.map((t) => (
                      <Pressable key={t.valor} accessibilityRole="radio" accessibilityState={{ checked: tipo === t.valor }} onPress={() => setTipo(t.valor)} style={[estilos.pill, tipo === t.valor && estilos.pillAtiva]}>
                        <Text style={[estilos.pillTexto, tipo === t.valor && estilos.pillTextoAtivo]}>{t.rotulo}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Campo rotulo="O que você percebeu" placeholder={tipo === 'efeito_adverso' ? 'Ex.: vomitou depois da dose' : 'Ex.: pelo mais brilhante'} value={texto} onChangeText={setTexto} maxLength={500} multiline />
                  <Campo rotulo="Quando" mascara="data" placeholder="dd/mm/aaaa" keyboardType="number-pad" value={data} onChangeText={setData} />
                  <BotaoPrimario titulo="Salvar anotação" carregando={salvando} onPress={adicionar} />
                </>
              )}
              <Text style={estilos.aviso}>{AVISO_OBSERVACAO}</Text>
            </>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingBottom: 48 },
  centro: { paddingVertical: 48 },
  corpo: { paddingHorizontal: 20, gap: 12 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 40 },
  bloco: { backgroundColor: colors.surface, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 18, gap: 6 },
  adverso: { backgroundColor: colors.warningSurface },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  linha: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.black },
  obsTipo: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.text },
  acaoLinha: { minHeight: 44, justifyContent: 'center' },
  acao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 16, backgroundColor: colors.white },
  pillAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  pillTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pillTextoAtivo: { color: colors.white },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted },
})
