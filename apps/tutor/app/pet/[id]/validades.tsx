import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../src/auth/AuthProvider'
import { AvisoOffline } from '../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { Campo } from '../../../src/components/Campo'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { useLembretes } from '../../../src/lembretes/LembretesProvider'
import { mensagemDeErro } from '../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../src/lib/erros'
import { agendarUmLembrete, cancelarLembrete } from '../../../src/notificacoes/sincronizarLembretes'
import { usePets } from '../../../src/pets/PetsProvider'
import { dataParaExibicao } from '../../../src/pets/types'
import { useLimitesPlano } from '../../../src/premium/useLimitesPlano'
import { isoLocal } from '../../../src/saude/diarioRegras'
import {
  AVISO_VALIDADE,
  DIAS_LEMBRETE_VALIDADE,
  ROTULO_TIPO_VALIDADE,
  conferirValidade,
  ordenarPorValidade,
  resumoValidades,
  situacaoValidade,
  textoValidade,
  type ItemValidade,
} from '../../../src/saude/validade'
import { carregarValidades, definirValidade } from '../../../src/saude/validadeDados'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'

/**
 * Validades dos remédios, suplementos e alimentos em uso do pet, do que vence
 * antes para o que vence depois. O tutor informa a data da embalagem e o app
 * avisa uma semana antes.
 */
export default function Validades() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { user } = useAuth()
  const { pets } = usePets()
  const { recarregar: recarregarLembretes } = useLembretes()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true
  const hoje = isoLocal(new Date())

  const [itens, setItens] = useState<ItemValidade[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [editando, setEditando] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    if (!id) return
    try {
      setItens(ordenarPorValidade(await carregarValidades(id)))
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

  function abrir(item: ItemValidade) {
    setEditando(item.id)
    setTexto(dataParaExibicao(item.validade))
  }

  async function salvar(item: ItemValidade, novoTexto: string) {
    if (!pet || !user) return
    const r = conferirValidade(novoTexto, hoje)
    if ('erro' in r) return Alert.alert('Confira a validade', r.erro)
    setSalvando(true)
    try {
      const feito = await definirValidade(item, r.validade, { petId: pet.id, petNome: pet.nome, tutorId: user.id, hoje })
      if (feito.lembreteApagado) await cancelarLembrete(feito.lembreteApagado).catch(() => undefined)
      if (feito.lembrete) await agendarUmLembrete(feito.lembrete).catch(() => undefined)
      if (feito.lembrete || feito.lembreteApagado) await recarregarLembretes().catch(() => undefined)
      setEditando(null)
      await carregar()
      if (feito.lembreteFalhou) Alert.alert('Validade salva', 'Não deu para criar o lembrete de aviso. A data continua aparecendo aqui.')
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  const resumo = itens ? resumoValidades(itens, hoje) : null

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <HeroiOnda titulo="Validades" subtitulo={pet?.nome} />
        <View style={estilos.corpo}>
          <AvisoOffline />
          {itens == null && !erro ? <ActivityIndicator color={colors.primaryDeep} style={estilos.centro} /> : null}
          {erro && itens == null ? <Text style={estilos.erro}>{erro}</Text> : null}

          {itens ? (
            <>
              {resumo ? <Text style={estilos.resumo}>{resumo}</Text> : null}
              {itens.length === 0 ? (
                <Text style={estilos.sub}>Nenhum remédio, suplemento ou alimento em uso. Cadastre um deles para acompanhar a validade aqui.</Text>
              ) : (
                <Text style={estilos.sub}>Informe a data da embalagem. O app avisa {DIAS_LEMBRETE_VALIDADE} dias antes de vencer.</Text>
              )}

              {itens.map((item) => {
                const situacao = situacaoValidade(item.validade, hoje)
                const aberto = editando === item.id
                return (
                  <View key={`${item.tipo}:${item.id}`} style={[estilos.bloco, situacao?.tipo === 'vencido' && estilos.vencido, situacao?.tipo === 'vence_logo' && estilos.logo]}>
                    <Text style={estilos.tipo}>{ROTULO_TIPO_VALIDADE[item.tipo]}</Text>
                    <Text style={estilos.nome}>{item.nome}</Text>
                    <Text style={[estilos.situacao, situacao?.tipo === 'vencido' && estilos.situacaoVencido]}>{textoValidade(item.validade, hoje)}</Text>

                    {aberto ? (
                      <View style={estilos.edicao}>
                        <Campo rotulo="Validade" placeholder="dd/mm/aaaa ou mm/aaaa" keyboardType="numbers-and-punctuation" value={texto} onChangeText={setTexto} maxLength={10} autoFocus />
                        <BotaoPrimario titulo="Salvar" carregando={salvando} onPress={() => salvar(item, texto)} />
                        <View style={estilos.acoes}>
                          {item.validade ? (
                            <Pressable accessibilityRole="button" disabled={salvando} onPress={() => salvar(item, '')} style={estilos.acaoLinha}>
                              <Text style={estilos.acaoPerigo}>Tirar a validade</Text>
                            </Pressable>
                          ) : null}
                          <Pressable accessibilityRole="button" disabled={salvando} onPress={() => setEditando(null)} style={estilos.acaoLinha}>
                            <Text style={estilos.acao}>Cancelar</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : somenteLeitura ? null : (
                      <Pressable accessibilityRole="button" accessibilityLabel={`${item.validade ? 'Alterar' : 'Informar'} a validade de ${item.nome}`} onPress={() => abrir(item)} style={estilos.acaoLinha}>
                        <Text style={estilos.acao}>{item.validade ? 'Alterar' : 'Informar a validade'}</Text>
                      </Pressable>
                    )}
                  </View>
                )
              })}
              <Text style={estilos.aviso}>{AVISO_VALIDADE}</Text>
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
  corpo: { paddingHorizontal: 24, gap: 12 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 40 },
  resumo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  bloco: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18, gap: 2 },
  vencido: { backgroundColor: colors.warningSurface, borderWidth: 1.5, borderColor: colors.emergency },
  logo: { backgroundColor: colors.warningSurface },
  tipo: { fontFamily: fontFamily.semiBold, fontSize: 12, color: colors.textMuted },
  nome: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  situacao: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.black },
  situacaoVencido: { fontFamily: fontFamily.bold, color: colors.emergency },
  edicao: { gap: 10, marginTop: 8 },
  acoes: { flexDirection: 'row', justifyContent: 'space-between' },
  acaoLinha: { minHeight: 44, justifyContent: 'center' },
  acao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  acaoPerigo: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.emergency },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted },
})
