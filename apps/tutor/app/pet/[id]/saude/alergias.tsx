import { PILULA, Aviso, Etiqueta, Linha, Lista, RotuloCampo, SecaoRotulo } from '../../../../src/components/Design'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { AvisoOffline } from '../../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { Campo } from '../../../../src/components/Campo'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { Interruptor } from '../../../../src/components/Interruptor'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { motivoSomenteLeitura } from '../../../../src/premium/limites'
import { useLimitesPlano } from '../../../../src/premium/useLimitesPlano'
import {
  ALERGIA_FORM_VAZIO,
  AVISO_ALERGIAS,
  detalheAlergia,
  GRAVIDADES,
  LIMITE_NOME_ALERGIA,
  LIMITE_REACAO,
  montarAlergia,
  ordenarAlergias,
  restricoesForaDoPerfil,
  TIPOS_ALERGIA,
  type Alergia,
  type AlergiaForm,
  type PerfilAlergias,
} from '../../../../src/saude/alergias'
import { apagarAlergia, carregarPerfilAlergias, salvarAlergia } from '../../../../src/saude/alergiasDados'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

/**
 * Perfil de alergias: a que o pet reage, como e se o veterinário confirmou.
 * Vai para a ficha de emergência, a carteirinha e, se o tutor liberar, para
 * o QR da coleira e o cuidador.
 */
export default function TelaAlergias() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [perfil, setPerfil] = useState<PerfilAlergias | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [form, setForm] = useState<AlergiaForm>(ALERGIA_FORM_VAZIO)
  const [editando, setEditando] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    if (!id) return
    try {
      setPerfil(await carregarPerfilAlergias(id))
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

  const alterar = (parte: Partial<AlergiaForm>) => setForm((f) => ({ ...f, ...parte }))

  function limpar() {
    setForm(ALERGIA_FORM_VAZIO)
    setEditando(null)
  }

  function editar(a: Alergia) {
    setEditando(a.id)
    setForm({ tipo: a.tipo, nome: a.nome, gravidade: a.gravidade, reacao: a.reacao ?? '', confirmada: a.confirmada })
  }

  async function salvar() {
    if (!pet || !perfil) return
    const r = montarAlergia(form, perfil.alergias, editando)
    if ('erro' in r) return Alert.alert('Confira a alergia', r.erro)
    setSalvando(true)
    try {
      await salvarAlergia(pet.id, r.alergia, editando)
      limpar()
      await carregar()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  function apagar(a: Alergia) {
    Alert.alert(`Tirar "${a.nome}" das alergias?`, 'Ela deixa de entrar nas próximas fichas e carteirinhas.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Tirar',
        style: 'destructive',
        onPress: () => {
          apagarAlergia(a.id).then(
            () => {
              if (editando === a.id) limpar()
              return carregar()
            },
            (e) => Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e))),
          )
        },
      },
    ])
  }

  const restricoes = perfil ? restricoesForaDoPerfil(perfil) : []
  const vazio = perfil != null && perfil.alergias.length === 0 && restricoes.length === 0

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <HeroiOnda icone="alerta" titulo="Alergias" subtitulo={pet?.nome} />
        <View style={estilos.corpo}>
          <AvisoOffline />
          {perfil == null && !erro ? <ActivityIndicator color={colors.primaryDeep} style={estilos.centro} /> : null}
          {erro ? <Text accessibilityRole="alert" style={estilos.erro}>{erro}</Text> : null}

          {perfil ? (
            <>
              {vazio ? <Text style={estilos.sub}>Nenhuma alergia cadastrada.</Text> : null}
              {!vazio ? (
                <Lista>
                  {ordenarAlergias(perfil.alergias).map((a) => (
                    <View key={a.id} style={estilos.item}>
                      <View style={estilos.flex}>
                        <View style={estilos.nomeLinha}>
                          <Text style={estilos.itemTitulo}>{a.nome}</Text>
                          {a.gravidade === 'grave' ? <Etiqueta texto="Grave" tom="perigo" /> : null}
                        </View>
                        <Text style={estilos.itemSub}>{detalheAlergia(a)}</Text>
                        {a.reacao ? <Text style={estilos.itemSub}>Reação: {a.reacao}</Text> : null}
                        {somenteLeitura ? null : (
                          <View style={estilos.acoes}>
                            <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${a.nome}`} onPress={() => editar(a)} style={estilos.acao}>
                              <Text style={estilos.acaoTexto}>Editar</Text>
                            </Pressable>
                            <Pressable accessibilityRole="button" accessibilityLabel={`Tirar ${a.nome}`} onPress={() => apagar(a)} style={estilos.acao}>
                              <Text style={[estilos.acaoTexto, estilos.perigo]}>Tirar</Text>
                            </Pressable>
                          </View>
                        )}
                      </View>
                    </View>
                  ))}
                  {restricoes.length > 0 ? (
                    <Linha icone="proibido" tom="saude" titulo={restricoes.map((r) => r.alimento).join(', ')} sub="Marcado em Restrições alimentares. Já entra na ficha." onPress={() => router.push({ pathname: '/pet/[id]/alimentacao/restricoes', params: { id } })} />
                  ) : null}
                </Lista>
              ) : null}
              {pet?.alergias?.trim() ? (
                <View style={estilos.livre}>
                  <Text style={estilos.livreTitulo}>Anotado no cadastro</Text>
                  <Text style={estilos.sub}>{pet.alergias}</Text>
                  <Text style={estilos.sub}>Este texto também vai na ficha. Dá para mudar em Compartilhar, no item Alergias e condições.</Text>
                </View>
              ) : null}

              {somenteLeitura ? (
                <Text style={estilos.sub}>{motivoSomenteLeitura(limites?.dados, id)}</Text>
              ) : (
                <>
                  <SecaoRotulo texto={editando ? 'Corrigir alergia' : 'Adicionar'} />
                  <Campo rotulo="Tem alergia a" placeholder="Ex.: frango, dipirona, abelha" value={form.nome} onChangeText={(nome) => alterar({ nome })} maxLength={LIMITE_NOME_ALERGIA} />
                  <RotuloCampo texto="Tipo" />
                  <View style={estilos.pills} accessibilityRole="radiogroup" accessibilityLabel="Tipo">
                    {TIPOS_ALERGIA.map((t) => (
                      <Pressable key={t.valor} accessibilityRole="radio" accessibilityState={{ checked: form.tipo === t.valor }} onPress={() => alterar({ tipo: t.valor })} style={[estilos.pill, form.tipo === t.valor && estilos.pillAtiva]}>
                        <Text style={[estilos.pillTexto, form.tipo === t.valor && estilos.pillTextoAtivo]}>{t.rotulo}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <RotuloCampo texto="Como foi a reação (opcional)" />
                  <View style={estilos.pills}>
                    {GRAVIDADES.map((g) => {
                      const ativa = form.gravidade === g.valor
                      return (
                        <Pressable key={g.valor} accessibilityRole="button" accessibilityState={{ selected: ativa }} onPress={() => alterar({ gravidade: ativa ? null : g.valor })} style={[estilos.pill, ativa && estilos.pillAtiva]}>
                          <Text style={[estilos.pillTexto, ativa && estilos.pillTextoAtivo]}>{g.rotulo}</Text>
                        </Pressable>
                      )
                    })}
                  </View>
                  <Campo rotulo="O que acontece (opcional)" placeholder="Ex.: inchaço no rosto e coceira" value={form.reacao} onChangeText={(reacao) => alterar({ reacao })} maxLength={LIMITE_REACAO} />
                  <Lista>
                    <Linha titulo="Confirmada pelo veterinário" sub="Desligado, aparece como suspeita" direita={<Interruptor ligado={form.confirmada} rotulo="Confirmada pelo veterinário" onToggle={() => alterar({ confirmada: !form.confirmada })} />} />
                  </Lista>
                  <BotaoPrimario titulo={editando ? 'Salvar alergia' : 'Adicionar alergia'} carregando={salvando} onPress={salvar} />
                  {editando ? (
                    <Pressable accessibilityRole="button" onPress={limpar} style={estilos.cancelar}>
                      <Text style={estilos.acaoTexto}>Cancelar a correção</Text>
                    </Pressable>
                  ) : null}
                </>
              )}
              <Aviso tom="azul" titulo={AVISO_ALERGIAS} sub="Aparece na ficha de emergência e na carteirinha quando você inclui Alergias e condições. No QR da coleira e no link do cuidador, só se você liberar lá." />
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
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 16 },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  item: { flexDirection: 'row', paddingVertical: 12 },
  nomeLinha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  itemSub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.text },
  acoes: { flexDirection: 'row', gap: 20 },
  acao: { minHeight: 44, justifyContent: 'center' },
  acaoTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  perigo: { color: colors.danger },
  livre: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 4 },
  livreTitulo: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: PILULA.base,
  pillAtiva: PILULA.ativa,
  pillTexto: PILULA.texto,
  pillTextoAtivo: PILULA.textoAtivo,
  cancelar: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
})
