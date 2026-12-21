import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { AvisoOffline } from '../../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { Campo } from '../../../../src/components/Campo'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { Interruptor } from '../../../../src/components/Interruptor'
import { carregarAlimentacao, carregarTransicoes, criarTransicao, encerrarTransicao, trocarAlimentoDoPlano } from '../../../../src/alimentacao/dados'
import {
  ADAPTACAO,
  AVISO_TRANSICAO,
  DURACOES_TRANSICAO,
  diaCurto,
  fasesDaTransicao,
  lembretesDaTransicao,
  montarTransicao,
  periodoFase,
  rotuloAdaptacao,
  situacaoDaTransicao,
  somarDias,
  textoFase,
  type Adaptacao,
  type Transicao,
} from '../../../../src/alimentacao/estoque'
import type { Alimento, RefeicaoPlano } from '../../../../src/alimentacao/regras'
import { useAuth } from '../../../../src/auth/AuthProvider'
import { useLembretes } from '../../../../src/lembretes/LembretesProvider'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { agendarUmLembrete, cancelarLembrete } from '../../../../src/notificacoes/sincronizarLembretes'
import { usePets } from '../../../../src/pets/PetsProvider'
import { dataParaExibicao, dataParaIso } from '../../../../src/pets/types'
import { useLimitesPlano } from '../../../../src/premium/useLimitesPlano'
import { isoLocal } from '../../../../src/saude/diarioRegras'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

function Pilula({ rotulo, ativa, onPress }: { rotulo: string; ativa: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: ativa }} onPress={onPress} style={[estilos.pill, ativa && estilos.pillAtiva]}>
      <Text style={[estilos.pillTexto, ativa && estilos.pillTextoAtivo]} numberOfLines={1}>{rotulo}</Text>
    </Pressable>
  )
}

/**
 * Troca de ração: o cronograma em quatro etapas da troca em andamento, o
 * começo de uma nova e o histórico das anteriores, com como o pet se adaptou.
 */
export default function TelaTransicao() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { user } = useAuth()
  const { pets } = usePets()
  const { recarregar: recarregarLembretes } = useLembretes()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [alimentos, setAlimentos] = useState<Alimento[]>([])
  const [plano, setPlano] = useState<RefeicaoPlano[]>([])
  const [transicoes, setTransicoes] = useState<Transicao[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  const hoje = isoLocal(new Date())
  const [deId, setDeId] = useState<string | null>(null)
  const [paraId, setParaId] = useState<string | null>(null)
  const [dias, setDias] = useState<number>(7)
  const [inicio, setInicio] = useState(dataParaExibicao(hoje))
  const [comLembretes, setComLembretes] = useState(true)

  const [encerrando, setEncerrando] = useState<'concluida' | 'interrompida' | null>(null)
  const [adaptacao, setAdaptacao] = useState<Adaptacao | null>(null)
  const [observacao, setObservacao] = useState('')

  const carregar = useCallback(async () => {
    if (!id) return
    try {
      const [dados, lista] = await Promise.all([carregarAlimentacao(id, isoLocal(new Date())), carregarTransicoes(id)])
      setAlimentos(dados.alimentos)
      setPlano(dados.plano)
      setTransicoes(lista)
      setErro(null)
      // Sugere como "atual" a ração que está no plano.
      setDeId((atual) => atual ?? dados.plano[0]?.alimento_id ?? null)
    } catch (e) {
      setErro(mensagemDeErro(textoDeErro(e)))
    }
  }, [id])

  useFocusEffect(
    useCallback(() => {
      carregar()
    }, [carregar]),
  )

  const ativa = transicoes?.find((t) => t.status === 'em_andamento') ?? null
  const anteriores = (transicoes ?? []).filter((t) => t.status !== 'em_andamento')
  const inicioIso = dataParaIso(inicio)

  async function comecar() {
    if (!pet || !user) return
    const conferencia = montarTransicao({ deId, paraId, dias, inicio: inicioIso ?? '' }, hoje, ativa != null)
    if ('erro' in conferencia) return Alert.alert('Confira a troca', conferencia.erro)
    const de = alimentos.find((a) => a.id === deId)
    const para = alimentos.find((a) => a.id === paraId)
    if (!de || !para || !inicioIso) return
    setSalvando(true)
    try {
      const itens = comLembretes ? lembretesDaTransicao({ inicio: inicioIso, dias, para_nome: para.nome }, pet.nome, hoje) : []
      const r = await criarTransicao({ pet_id: pet.id, de, para, inicio: inicioIso, dias }, comLembretes ? { tutorId: user.id, itens } : null)
      await Promise.all(r.lembretesCriados.map((l) => agendarUmLembrete(l).catch(() => undefined)))
      if (r.lembretesCriados.length > 0) await recarregarLembretes().catch(() => undefined)
      if (r.lembretesFalharam) Alert.alert('Troca criada, sem lembretes', 'O cronograma foi salvo, mas os lembretes não puderam ser criados. Você pode acompanhar as etapas por esta tela.')
      await carregar()
    } catch (e) {
      Alert.alert('Não deu para começar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  async function encerrar() {
    if (!ativa || !encerrando || !pet) return
    if (observacao.length > 400) return Alert.alert('Anotação longa', 'A anotação pode ter até 400 caracteres.')
    setSalvando(true)
    try {
      await encerrarTransicao(ativa, encerrando, adaptacao, observacao.trim() || null)
      await Promise.all(ativa.reminder_ids.map((r) => cancelarLembrete(r).catch(() => undefined)))
      if (ativa.reminder_ids.length > 0) await recarregarLembretes().catch(() => undefined)
      const concluida = encerrando === 'concluida'
      setEncerrando(null)
      setAdaptacao(null)
      setObservacao('')
      await carregar()
      // Ao concluir, oferece passar o plano para a ração nova; nada muda sem o tutor pedir.
      const { de_alimento_id: de, para_alimento_id: para } = ativa
      if (concluida && de && para && plano.some((r) => r.alimento_id === de)) {
        Alert.alert('Passar o plano para a ração nova?', `As refeições que hoje usam ${ativa.de_nome} passam a usar ${ativa.para_nome}, com as mesmas quantidades. Confira se a quantidade da ração nova é a mesma com o veterinário ou a embalagem.`, [
          { text: 'Agora não', style: 'cancel' },
          {
            text: 'Passar o plano',
            onPress: () => {
              trocarAlimentoDoPlano(pet.id, de, para).then(carregar, (e) => Alert.alert('Não deu para mudar o plano', mensagemDeErro(textoDeErro(e))))
            },
          },
        ])
      }
    } catch (e) {
      Alert.alert('Não deu para encerrar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  const situacao = ativa ? situacaoDaTransicao(ativa, hoje) : null

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <HeroiOnda titulo="Troca de ração" subtitulo={pet?.nome} />
        <View style={estilos.corpo}>
          <AvisoOffline />
          {transicoes == null && !erro ? <ActivityIndicator color={colors.primaryDeep} style={estilos.centro} /> : null}
          {erro && transicoes == null ? <Text style={estilos.erro}>{erro}</Text> : null}

          {ativa && situacao ? (
            <View style={estilos.bloco}>
              <Text style={estilos.secao}>{`${ativa.de_nome} → ${ativa.para_nome}`}</Text>
              <Text style={estilos.destaque}>
                {situacao.quando === 'antes'
                  ? `Começa em ${diaCurto(ativa.inicio)}`
                  : situacao.quando === 'depois'
                    ? 'O cronograma terminou. Encerre a troca e conte como foi.'
                    : `Hoje, dia ${situacao.dia} de ${ativa.dias}: ${textoFase(situacao.fase.nova).toLocaleLowerCase('pt-BR')}`}
              </Text>
              {fasesDaTransicao(ativa.inicio, ativa.dias).map((f) => {
                const atual = situacao.quando === 'durante' && situacao.fase.inicio === f.inicio
                return (
                  <View key={f.inicio} style={[estilos.fase, atual && estilos.faseAtual]} accessible accessibilityLabel={`${periodoFase(f)}: ${textoFase(f.nova)}${atual ? ', etapa de hoje' : ''}`}>
                    <Text style={estilos.faseQuando}>{periodoFase(f)}</Text>
                    <Text style={[estilos.faseTexto, atual && estilos.faseTextoAtual]}>{textoFase(f.nova)}</Text>
                  </View>
                )
              })}
              <Text style={estilos.sub}>As porcentagens valem sobre a quantidade de cada refeição do plano.</Text>

              {somenteLeitura ? null : encerrando ? (
                <>
                  <Text style={estilos.secao}>{encerrando === 'concluida' ? 'Como o pet se adaptou?' : 'Por que parou? Como o pet reagiu?'}</Text>
                  <View style={estilos.pills} accessibilityRole="radiogroup">
                    {ADAPTACAO.map((a) => (
                      <Pilula key={a.valor} rotulo={a.rotulo} ativa={adaptacao === a.valor} onPress={() => setAdaptacao(adaptacao === a.valor ? null : a.valor)} />
                    ))}
                  </View>
                  <Campo rotulo="Anotação (opcional)" placeholder="Ex.: fezes moles no 3º dia, depois normalizou" value={observacao} onChangeText={setObservacao} maxLength={400} multiline />
                  <BotaoPrimario titulo={encerrando === 'concluida' ? 'Concluir a troca' : 'Interromper a troca'} carregando={salvando} onPress={encerrar} />
                  <Pressable accessibilityRole="button" onPress={() => setEncerrando(null)} hitSlop={8} style={estilos.linha}>
                    <Text style={estilos.cancelar}>Voltar</Text>
                  </Pressable>
                </>
              ) : (
                <View style={estilos.acoes}>
                  <Pressable accessibilityRole="button" onPress={() => setEncerrando('concluida')} style={estilos.linha}>
                    <Text style={estilos.acao}>Concluir a troca</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => setEncerrando('interrompida')} style={estilos.linha}>
                    <Text style={estilos.perigo}>Interromper</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : null}

          {transicoes && !ativa && !somenteLeitura ? (
            alimentos.length < 2 ? (
              <Text style={estilos.sub}>Para montar o cronograma, cadastre a ração atual e a ração nova em Alimentação.</Text>
            ) : (
              <>
                <Text style={estilos.secao}>Ração atual</Text>
                <View style={estilos.pills} accessibilityRole="radiogroup">
                  {alimentos.map((a) => (
                    <Pilula key={a.id} rotulo={a.nome} ativa={deId === a.id} onPress={() => setDeId(a.id)} />
                  ))}
                </View>
                <Text style={estilos.secao}>Ração nova</Text>
                <View style={estilos.pills} accessibilityRole="radiogroup">
                  {alimentos.filter((a) => a.id !== deId).map((a) => (
                    <Pilula key={a.id} rotulo={a.nome} ativa={paraId === a.id} onPress={() => setParaId(a.id)} />
                  ))}
                </View>
                <Text style={estilos.secao}>Duração</Text>
                <View style={estilos.pills} accessibilityRole="radiogroup">
                  {DURACOES_TRANSICAO.map((d) => (
                    <Pilula key={d} rotulo={`${d} dias`} ativa={dias === d} onPress={() => setDias(d)} />
                  ))}
                </View>
                <Campo rotulo="Começa em" mascara="data" placeholder="dd/mm/aaaa" keyboardType="number-pad" value={inicio} onChangeText={setInicio} />
                {inicioIso ? (
                  <View style={estilos.bloco}>
                    <Text style={estilos.sub}>{`De ${diaCurto(inicioIso)} a ${diaCurto(somarDias(inicioIso, dias - 1))}`}</Text>
                    {fasesDaTransicao(inicioIso, dias).map((f) => (
                      <View key={f.inicio} style={estilos.fase}>
                        <Text style={estilos.faseQuando}>{periodoFase(f)}</Text>
                        <Text style={estilos.faseTexto}>{textoFase(f.nova)}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                <View style={estilos.interruptor}>
                  <Text style={[estilos.faseTexto, estilos.flex]}>Lembrar no começo de cada etapa</Text>
                  <Interruptor ligado={comLembretes} rotulo="Lembrar no começo de cada etapa" onToggle={() => setComLembretes((v) => !v)} />
                </View>
                <BotaoPrimario titulo="Começar a troca" carregando={salvando} onPress={comecar} />
              </>
            )
          ) : null}

          {transicoes ? <Text style={estilos.aviso}>{AVISO_TRANSICAO}</Text> : null}

          {anteriores.length > 0 ? (
            <>
              <Text style={estilos.secao}>Histórico de trocas</Text>
              {anteriores.map((t) => (
                <View key={t.id} style={estilos.bloco}>
                  <Text style={estilos.faseTexto}>{`${t.de_nome} → ${t.para_nome}`}</Text>
                  <Text style={estilos.sub}>
                    {[`${dataParaExibicao(t.inicio)}, ${t.dias} dias`, t.status === 'concluida' ? 'concluída' : 'interrompida', rotuloAdaptacao(t.adaptacao)?.toLocaleLowerCase('pt-BR')].filter(Boolean).join(' · ')}
                  </Text>
                  {t.observacao ? <Text style={estilos.sub}>{t.observacao}</Text> : null}
                </View>
              ))}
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
  bloco: { backgroundColor: colors.surface, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 18, gap: 8 },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  destaque: { fontFamily: fontFamily.semiBold, fontSize: 15, lineHeight: 21, color: colors.black },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  fase: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40, borderRadius: 14, paddingHorizontal: 12, backgroundColor: colors.background },
  faseAtual: { backgroundColor: colors.primary },
  faseQuando: { width: 104, fontFamily: fontFamily.medium, fontSize: 13, color: colors.text },
  faseTexto: { flex: 1, fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  faseTextoAtual: { fontFamily: fontFamily.bold },
  acoes: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  linha: { minHeight: 44, justifyContent: 'center' },
  acao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  perigo: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.danger },
  cancelar: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, maxWidth: '100%', justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 16, backgroundColor: colors.white },
  pillAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  pillTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pillTextoAtivo: { color: colors.white },
  interruptor: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted },
})
