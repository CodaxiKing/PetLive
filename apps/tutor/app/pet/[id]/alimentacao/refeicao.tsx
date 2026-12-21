import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { Campo } from '../../../../src/components/Campo'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { apagarRefeicao, carregarAlimentacao, salvarRefeicao } from '../../../../src/alimentacao/dados'
import { REFEICAO_VAZIA, UNIDADES, formatarQuantidade, montarRefeicao, type Alimento, type RefeicaoForm, type RefeicaoPlano, type Unidade } from '../../../../src/alimentacao/regras'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { isoLocal } from '../../../../src/saude/diarioRegras'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

/** Uma refeição do plano: alimento, horário e a quantidade orientada pelo veterinário ou pela embalagem. */
export default function TelaRefeicao() {
  const { id, refeicao: refeicaoId } = useLocalSearchParams<{ id: string; refeicao?: string }>()
  const { pets } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null

  const [form, setForm] = useState<RefeicaoForm>(REFEICAO_VAZIA)
  const [alimentos, setAlimentos] = useState<Alimento[] | null>(null)
  const [outras, setOutras] = useState<RefeicaoPlano[]>([])
  const [salvando, setSalvando] = useState(false)
  const mudar = (parte: Partial<RefeicaoForm>) => setForm((f) => ({ ...f, ...parte }))

  useFocusEffect(
    useCallback(() => {
      if (!id || alimentos) return
      carregarAlimentacao(id, isoLocal(new Date())).then(
        (d) => {
          const atual = refeicaoId ? d.plano.find((r) => r.id === refeicaoId) : null
          if (refeicaoId && !atual) return router.back()
          setOutras(d.plano.filter((r) => r.id !== refeicaoId))
          if (atual) {
            setForm({
              alimentoId: atual.alimento_id,
              horario: atual.horario,
              quantidade: String(atual.quantidade).replace('.', ','),
              unidade: UNIDADES.some((u) => u.valor === atual.unidade) ? (atual.unidade as Unidade) : 'g',
              observacao: atual.observacao ?? '',
            })
          } else if (d.alimentos.length === 1) {
            setForm((f) => ({ ...f, alimentoId: d.alimentos[0]!.id }))
          }
          setAlimentos(d.alimentos)
        },
        (e) => {
          Alert.alert('Não deu para abrir', mensagemDeErro(textoDeErro(e)))
          router.back()
        },
      )
    }, [id, refeicaoId, alimentos]),
  )

  async function salvar() {
    if (!pet) return
    const r = montarRefeicao(form, outras)
    if ('erro' in r) return Alert.alert('Confira a refeição', r.erro)
    setSalvando(true)
    try {
      await salvarRefeicao(pet.id, r.refeicao, refeicaoId)
      router.back()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  function apagar() {
    if (!refeicaoId) return
    Alert.alert('Tirar esta refeição do plano?', 'O histórico do que já foi servido continua guardado.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Tirar do plano',
        style: 'destructive',
        onPress: () => {
          apagarRefeicao(refeicaoId).then(() => router.back(), (e) => Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e))))
        },
      },
    ])
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <HeroiOnda titulo={refeicaoId ? 'Editar refeição' : 'Nova refeição'} subtitulo={pet?.nome} />
        {!alimentos ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : (
          <View style={estilos.corpo}>
            <Text style={estilos.secao}>Alimento</Text>
            {alimentos.length === 0 ? <Text style={estilos.sub}>Cadastre primeiro a ração ou o alimento do pet.</Text> : null}
            <View style={estilos.pills} accessibilityRole="radiogroup">
              {alimentos.map((a) => (
                <Pressable key={a.id} accessibilityRole="radio" accessibilityState={{ checked: form.alimentoId === a.id }} onPress={() => mudar({ alimentoId: a.id })} style={[estilos.pill, form.alimentoId === a.id && estilos.pillAtiva]}>
                  <Text style={[estilos.pillTexto, form.alimentoId === a.id && estilos.pillTextoAtivo]} numberOfLines={1}>{a.nome}</Text>
                </Pressable>
              ))}
            </View>

            <Campo rotulo="Horário" variante="amarelo" placeholder="Ex.: 07:30" keyboardType="number-pad" mascara="hora" value={form.horario} onChangeText={(horario) => mudar({ horario })} maxLength={5} />
            {outras.length > 0 ? <Text style={estilos.sub}>Já no plano: {outras.map((o) => `${o.horario} (${formatarQuantidade(o.quantidade, o.unidade)})`).join(', ')}</Text> : null}

            <Campo rotulo="Quantidade" placeholder="Ex.: 80 ou 0,5" keyboardType="decimal-pad" value={form.quantidade} onChangeText={(quantidade) => mudar({ quantidade })} maxLength={7} />
            <View style={estilos.pills} accessibilityRole="radiogroup" accessibilityLabel="Unidade da quantidade">
              {UNIDADES.map((u) => (
                <Pressable key={u.valor} accessibilityRole="radio" accessibilityState={{ checked: form.unidade === u.valor }} onPress={() => mudar({ unidade: u.valor })} style={[estilos.pill, form.unidade === u.valor && estilos.pillAtiva]}>
                  <Text style={[estilos.pillTexto, form.unidade === u.valor && estilos.pillTextoAtivo]}>{u.rotulo}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={estilos.sub}>Use a quantidade orientada pelo veterinário ou a da tabela da embalagem. O PetLive não calcula porção.</Text>

            <Campo rotulo="Observação (opcional)" placeholder="Ex.: umedecer com água morna" value={form.observacao} onChangeText={(observacao) => mudar({ observacao })} maxLength={200} />

            <BotaoPrimario titulo={refeicaoId ? 'Salvar' : 'Adicionar ao plano'} carregando={salvando} desabilitado={alimentos.length === 0} onPress={salvar} />
            {refeicaoId ? (
              <Pressable accessibilityRole="button" onPress={apagar} hitSlop={8} style={estilos.apagar}>
                <Text style={estilos.apagarTexto}>Tirar do plano</Text>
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
  corpo: { paddingHorizontal: 20, gap: 12 },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, maxWidth: '100%', justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 16, backgroundColor: colors.white },
  pillAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  pillTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pillTextoAtivo: { color: colors.white },
  apagar: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  apagarTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.danger },
})
