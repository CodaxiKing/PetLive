import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { AvisoOffline } from '../../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { Campo } from '../../../../src/components/Campo'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { apagarRestricao, carregarRestricoes, criarRestricao } from '../../../../src/alimentacao/dados'
import { MOTIVOS_RESTRICAO, montarRestricao, rotuloMotivo, type MotivoRestricao, type Restricao } from '../../../../src/alimentacao/regras'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { useLimitesPlano } from '../../../../src/premium/useLimitesPlano'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

/**
 * Restrições alimentares: o que o pet não pode comer e por quê. Quem divide
 * a guarda vê a mesma lista, e o cuidador temporário a recebe no link.
 */
export default function TelaRestricoes() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [lista, setLista] = useState<Restricao[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [alimento, setAlimento] = useState('')
  const [motivo, setMotivo] = useState<MotivoRestricao | null>(null)
  const [observacao, setObservacao] = useState('')
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    if (!id) return
    try {
      setLista(await carregarRestricoes(id))
      setErro(null)
    } catch (e) {
      setErro(mensagemDeErro(textoDeErro(e)))
    }
  }, [id])

  useFocusEffect(
    useCallback(() => {
      carregar()
    }, [carregar]),
  )

  async function adicionar() {
    if (!pet || !lista) return
    const r = montarRestricao(alimento, motivo, observacao, lista)
    if ('erro' in r) return Alert.alert('Confira a restrição', r.erro)
    setSalvando(true)
    try {
      await criarRestricao(pet.id, r.restricao)
      setAlimento('')
      setMotivo(null)
      setObservacao('')
      await carregar()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  function apagar(r: Restricao) {
    Alert.alert(`Tirar "${r.alimento}" das restrições?`, undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Tirar',
        style: 'destructive',
        onPress: () => {
          apagarRestricao(r.id).then(carregar, (e) => Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e))))
        },
      },
    ])
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <HeroiOnda titulo="Não pode comer" subtitulo={pet?.nome} />
        <View style={estilos.corpo}>
          <AvisoOffline />
          {lista == null && !erro ? <ActivityIndicator color={colors.primaryDeep} style={estilos.centro} /> : null}
          {erro && lista == null ? <Text style={estilos.erro}>{erro}</Text> : null}

          {lista ? (
            <>
              {lista.length === 0 ? <Text style={estilos.sub}>Nenhuma restrição cadastrada.</Text> : null}
              {lista.map((r) => (
                <View key={r.id} style={estilos.item}>
                  <View style={estilos.flex}>
                    <Text style={estilos.itemTitulo}>{r.alimento}</Text>
                    <Text style={estilos.sub}>
                      {rotuloMotivo(r.motivo)}
                      {r.observacao ? ` · ${r.observacao}` : ''}
                    </Text>
                  </View>
                  {somenteLeitura ? null : (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Tirar ${r.alimento} das restrições`} hitSlop={10} onPress={() => apagar(r)} style={estilos.tirar}>
                      <Text style={estilos.tirarTexto}>Tirar</Text>
                    </Pressable>
                  )}
                </View>
              ))}

              {somenteLeitura ? null : (
                <>
                  <Text style={estilos.secao}>Adicionar</Text>
                  <Campo rotulo="Alimento ou ingrediente" variante="amarelo" placeholder="Ex.: frango" value={alimento} onChangeText={setAlimento} maxLength={80} />
                  <View style={estilos.pills} accessibilityRole="radiogroup" accessibilityLabel="Motivo">
                    {MOTIVOS_RESTRICAO.map((m) => (
                      <Pressable key={m.valor} accessibilityRole="radio" accessibilityState={{ checked: motivo === m.valor }} onPress={() => setMotivo(m.valor)} style={[estilos.pill, motivo === m.valor && estilos.pillAtiva]}>
                        <Text style={[estilos.pillTexto, motivo === m.valor && estilos.pillTextoAtivo]}>{m.rotulo}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Campo rotulo="Observação (opcional)" placeholder="Ex.: dá coceira e vômito" value={observacao} onChangeText={setObservacao} maxLength={200} />
                  <BotaoPrimario titulo="Adicionar restrição" carregando={salvando} onPress={adicionar} />
                </>
              )}
              <Text style={estilos.aviso}>
                Esta lista aparece para quem divide a guarda e no link do cuidador temporário. Ela guarda o que você e o veterinário já sabem; o PetLive não avalia se um alimento é seguro.
              </Text>
            </>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingBottom: 48 },
  centro: { paddingVertical: 48 },
  corpo: { paddingHorizontal: 20, gap: 12 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 40 },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.warningSurface, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 16 },
  itemTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  tirar: { minHeight: 44, justifyContent: 'center' },
  tirarTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.danger },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 16, backgroundColor: colors.white },
  pillAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  pillTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pillTextoAtivo: { color: colors.white },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
})
