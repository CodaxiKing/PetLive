import { PILULA, Aviso, Linha, Lista, RotuloCampo, SecaoRotulo } from '../../../../src/components/Design'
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
        <HeroiOnda icone="proibido" titulo="Não pode comer" subtitulo={pet?.nome} />
        <View style={estilos.corpo}>
          <AvisoOffline />
          {lista == null && !erro ? <ActivityIndicator color={colors.primaryDeep} style={estilos.centro} /> : null}
          {erro && lista == null ? <Text style={estilos.erro}>{erro}</Text> : null}

          {lista ? (
            <>
              {lista.length === 0 ? <Text style={estilos.sub}>Nenhuma restrição cadastrada.</Text> : null}
              {lista.length ? (
                <Lista>
                  {lista.map((r) => (
                    <Linha
                      key={r.id}
                      icone="proibido"
                      tom="saude"
                      titulo={r.alimento}
                      sub={`${rotuloMotivo(r.motivo)}${r.observacao ? ` · ${r.observacao}` : ''}`}
                      direita={somenteLeitura ? undefined : (
                        <Pressable accessibilityRole="button" accessibilityLabel={`Tirar ${r.alimento} das restrições`} onPress={() => apagar(r)} style={estilos.tirar}>
                          <Text style={estilos.tirarTexto}>Tirar</Text>
                        </Pressable>
                      )}
                    />
                  ))}
                </Lista>
              ) : null}
              {somenteLeitura ? null : (
                <>
                  <SecaoRotulo texto="Adicionar" />
                  <Campo rotulo="Alimento ou ingrediente" placeholder="Ex.: frango" value={alimento} onChangeText={setAlimento} maxLength={80} />
                  <RotuloCampo texto="Motivo" />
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
              <Aviso tom="azul" titulo="Quem cuida também vê" sub="Esta lista aparece para quem divide a guarda e no link do cuidador temporário. O PetLive não avalia se um alimento é seguro." />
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
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  tirar: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  tirarTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.danger },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: PILULA.base,
  pillAtiva: PILULA.ativa,
  pillTexto: PILULA.texto,
  pillTextoAtivo: PILULA.textoAtivo,
})
