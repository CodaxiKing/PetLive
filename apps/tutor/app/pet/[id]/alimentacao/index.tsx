import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Tocavel } from '../../../../src/components/Animacoes'
import { AvisoOffline } from '../../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { Icone } from '../../../../src/components/Icone'
import { apagarServida, carregarAlimentacao, definirComeu, registrarPetisco, servirRefeicao, type DadosAlimentacao } from '../../../../src/alimentacao/dados'
import {
  AVISO_ALIMENTACAO,
  COMEU,
  formatarQuantidade,
  lerQuantidade,
  petiscosDoDia,
  refeicoesDoDia,
  resumoDoDia,
  rotuloComeu,
  rotuloTipoAlimento,
  textoRestricoes,
  totalDoPlano,
  type RefeicaoDoDia,
  type RefeicaoServida,
} from '../../../../src/alimentacao/regras'
import { consumoDiarioG, formatarPeso, previsaoRacao, situacaoDaTransicao, textoFase, textoPrevisaoRacao } from '../../../../src/alimentacao/estoque'
import { carregarCuidadores, nomeAutor, type Cuidadores } from '../../../../src/guarda/guarda'
import { dietaAtual } from '../../../../src/alimentacao/dietas'
import { TEXTO_SITUACAO, kcalDoDia, revisaoVencida, rotuloAbordagem, situacaoMeta, type Dieta } from '../../../../src/alimentacao/meta'
import { useAuth } from '../../../../src/auth/AuthProvider'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { useLimitesPlano } from '../../../../src/premium/useLimitesPlano'
import { isoLocal } from '../../../../src/saude/diarioRegras'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

const p2 = (n: number) => String(n).padStart(2, '0')

function textoTroca(t: DadosAlimentacao['transicao'], hoje: string): string {
  if (!t) return 'Cronograma para mudar de ração aos poucos e histórico das trocas'
  const s = situacaoDaTransicao(t, hoje)
  if (s.quando === 'antes') return `Para ${t.para_nome}: começa em ${s.faltam} ${s.faltam === 1 ? 'dia' : 'dias'}`
  if (s.quando === 'depois') return `Para ${t.para_nome}: cronograma terminado, falta encerrar`
  return `Para ${t.para_nome}: dia ${s.dia} de ${t.dias} · ${textoFase(s.fase.nova).toLocaleLowerCase('pt-BR')}`
}
const horaAgora = () => `${p2(new Date().getHours())}:${p2(new Date().getMinutes())}`
const horaDe = (iso: string) => `${p2(new Date(iso).getHours())}:${p2(new Date(iso).getMinutes())}`

/**
 * Alimentação do pet: o que ele não pode comer, as refeições de hoje com o
 * "Servi", os petiscos do dia e os alimentos cadastrados. Quem divide a
 * guarda vê a mesma tela, então a refeição não é servida duas vezes.
 */
export default function TelaAlimentacao() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [dados, setDados] = useState<DadosAlimentacao | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [cuidadores, setCuidadores] = useState<Cuidadores | null>(null)
  const [dieta, setDieta] = useState<Dieta | null>(null)
  const [servindo, setServindo] = useState<string | null>(null)
  const [petisco, setPetisco] = useState<{ nome: string; quantidade: string } | null>(null)
  const [salvandoPetisco, setSalvandoPetisco] = useState(false)

  const carregar = useCallback(async () => {
    if (!id) return
    try {
      setDados(await carregarAlimentacao(id, isoLocal(new Date())))
      setErro(null)
    } catch (e) {
      setErro(mensagemDeErro(textoDeErro(e)))
    }
  }, [id])

  useFocusEffect(
    useCallback(() => {
      carregar()
      if (id) carregarCuidadores(id).then(setCuidadores, () => undefined)
      // A dieta é um extra da tela: se falhar, a alimentação continua aparecendo.
      if (id) dietaAtual(id).then(setDieta, () => setDieta(null))
    }, [carregar, id]),
  )

  if (!pet) return <View style={estilos.tela} />

  const hoje = isoLocal(new Date())
  const refeicoes = dados ? refeicoesDoDia(dados.plano, dados.alimentos, dados.servidas, hoje, horaAgora()) : []
  const petiscos = dados ? petiscosDoDia(dados.servidas, hoje) : []
  const total = dados ? totalDoPlano(dados.plano) : ''
  const calorias = dados ? kcalDoDia(dados.servidas.filter((s) => s.dia === hoje), dados.alimentos) : null
  const meta = dieta?.kcal_dia && calorias ? situacaoMeta(calorias.kcal, dieta.kcal_dia) : null
  // Só mostra quem serviu quando o pet tem mais de uma pessoa cuidando.
  const porQuem = (s: RefeicaoServida) => {
    if (!cuidadores || cuidadores.pessoas.length === 0 || !s.criado_por) return null
    const nome = nomeAutor(s.criado_por, session?.user.id, cuidadores)
    return nome === 'Você' ? 'você' : nome
  }
  const ir = (pathname: '/pet/[id]/alimentacao/alimento' | '/pet/[id]/alimentacao/refeicao' | '/pet/[id]/alimentacao/restricoes' | '/pet/[id]/alimentacao/transicao' | '/pet/[id]/alimentacao/dieta', extra: Record<string, string> = {}) =>
    router.push({ pathname, params: { id: pet.id, ...extra } })

  async function servir(r: RefeicaoDoDia) {
    setServindo(r.plano.id)
    try {
      const marcou = await servirRefeicao(r.plano, r.alimento?.nome ?? 'Refeição', hoje)
      if (!marcou) Alert.alert('Já foi servida', 'Outra pessoa que cuida do pet já marcou esta refeição hoje.')
    } catch (e) {
      Alert.alert('Não deu para marcar', mensagemDeErro(textoDeErro(e)))
    } finally {
      await carregar()
      setServindo(null)
    }
  }

  function opcoesDaServida(s: RefeicaoServida, titulo: string) {
    if (somenteLeitura) return
    const marcar = (comeu: string | null) => () => {
      definirComeu(s.id, comeu).then(carregar, (e) => Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e))))
    }
    Alert.alert(titulo, 'Como foi esta refeição?', [
      ...COMEU.map((c) => ({ text: c.rotulo, onPress: marcar(c.valor) })),
      {
        text: 'Desfazer o "servi"',
        style: 'destructive' as const,
        onPress: () => {
          apagarServida(s.id).then(carregar, (e) => Alert.alert('Não deu para desfazer', mensagemDeErro(textoDeErro(e))))
        },
      },
      { text: 'Fechar', style: 'cancel' as const },
    ])
  }

  function apagarPetisco(s: RefeicaoServida) {
    if (somenteLeitura) return
    Alert.alert(`Apagar o petisco "${s.alimento_nome}"?`, undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => {
          apagarServida(s.id).then(carregar, (e) => Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e))))
        },
      },
    ])
  }

  async function salvarPetisco() {
    if (!petisco) return
    const nome = petisco.nome.trim().replace(/\s+/g, ' ')
    if (!nome || nome.length > 80) return Alert.alert('Qual petisco?', 'Digite o nome do petisco, com até 80 caracteres.')
    const quantidade = lerQuantidade(petisco.quantidade, 100)
    if (quantidade === undefined) return Alert.alert('Quantidade', 'Digite quantas unidades, como 1 ou 2, ou deixe em branco.')
    setSalvandoPetisco(true)
    try {
      await registrarPetisco(pet!.id, nome, quantidade, hoje)
      setPetisco(null)
      await carregar()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvandoPetisco(false)
    }
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda subtitulo={pet.nome} titulo="Alimentação" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <AvisoOffline />

        {dados == null && !erro ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : null}
        {erro && dados == null ? <Text style={estilos.erro}>{erro}</Text> : null}

        {dados ? (
          <>
            <Tocavel
              accessibilityRole="button"
              accessibilityLabel={dados.restricoes.length ? `Não pode comer: ${textoRestricoes(dados.restricoes)}` : 'Restrições alimentares: nenhuma cadastrada'}
              onPress={() => ir('/pet/[id]/alimentacao/restricoes')}
              style={[estilos.restricoes, dados.restricoes.length === 0 && estilos.restricoesVazio]}
            >
              <View style={estilos.flex}>
                <Text style={estilos.restricoesTitulo}>{dados.restricoes.length ? 'Não pode comer' : 'Restrições alimentares'}</Text>
                <Text style={estilos.restricoesTexto}>{dados.restricoes.length ? textoRestricoes(dados.restricoes) : 'Nenhuma cadastrada. Toque para adicionar alergias e alimentos proibidos pelo veterinário.'}</Text>
              </View>
              <Icone nome="seta" size={16} cor={colors.black} />
            </Tocavel>

            <Tocavel
              accessibilityRole="button"
              accessibilityLabel={dieta ? `Dieta do veterinário: ${dieta.dieta_terapeutica ?? rotuloAbordagem(dieta.abordagem)}` : 'Cadastrar a dieta do veterinário'}
              onPress={() => ir('/pet/[id]/alimentacao/dieta')}
              style={estilos.bloco}
            >
              <View style={estilos.blocoTopo}>
                <View style={estilos.flex}>
                  <Text style={estilos.secao}>{dieta ? (dieta.dieta_terapeutica ? `Dieta ${dieta.dieta_terapeutica.toLocaleLowerCase('pt-BR')}` : rotuloAbordagem(dieta.abordagem)) : 'Dieta do veterinário'}</Text>
                  <Text style={estilos.sub}>
                    {dieta
                      ? [dieta.kcal_dia ? `Meta de ${dieta.kcal_dia} kcal por dia` : null, `por ${dieta.profissional}`].filter(Boolean).join(' · ')
                      : 'Meta de calorias, dieta terapêutica ou plano de alimentação natural passado pelo profissional'}
                  </Text>
                  {meta && calorias ? (
                    <>
                      <View style={estilos.barra} accessibilityLabel={`Hoje: ${calorias.kcal} de ${dieta!.kcal_dia} kcal`}>
                        <View style={[estilos.barraCheia, { width: `${Math.min(100, meta.porcentagem)}%` }, meta.situacao === 'acima' && estilos.barraAcima]} />
                      </View>
                      <Text style={meta.situacao === 'acima' ? estilos.atrasada : estilos.sub}>
                        Hoje: {calorias.kcal} de {dieta!.kcal_dia} kcal · {TEXTO_SITUACAO[meta.situacao]}
                        {calorias.semDado ? ` · ${calorias.semDado} ${calorias.semDado === 1 ? 'item' : 'itens'} sem calorias cadastradas` : ''}
                      </Text>
                    </>
                  ) : null}
                  {dieta && revisaoVencida(dieta, hoje) ? <Text style={estilos.atrasada}>Hora de revisar a dieta com o profissional</Text> : null}
                </View>
                <Icone nome="seta" size={16} cor={colors.textMuted} />
              </View>
            </Tocavel>

            <Tocavel accessibilityRole="button" accessibilityLabel="Posso dar isso? Consultar se um alimento é seguro" onPress={() => router.push({ pathname: '/alimentacao/consultor', params: { pet: pet.id } })} style={[estilos.bloco, estilos.blocoTopo]}>
              <View style={estilos.flex}>
                <Text style={estilos.secao}>Posso dar isso?</Text>
                <Text style={estilos.sub}>Busque um alimento e veja se é seguro, pede moderação ou é tóxico</Text>
              </View>
              <Icone nome="seta" size={16} cor={colors.textMuted} />
            </Tocavel>

            <View style={estilos.bloco}>
              <View style={estilos.blocoTopo}>
                <View style={estilos.flex}>
                  <Text style={estilos.secao}>Refeições de hoje</Text>
                  <Text style={estilos.sub}>
                    {resumoDoDia(refeicoes)}
                    {total ? ` · plano de ${total} por dia` : ''}
                  </Text>
                </View>
                {somenteLeitura || dados.alimentos.length === 0 ? null : (
                  <Pressable accessibilityRole="button" accessibilityLabel="Adicionar refeição ao plano" hitSlop={10} onPress={() => ir('/pet/[id]/alimentacao/refeicao')}>
                    <Text style={estilos.acao}>Adicionar</Text>
                  </Pressable>
                )}
              </View>
              {refeicoes.length === 0 ? (
                <Text style={estilos.sub}>
                  {dados.alimentos.length === 0 ? 'Cadastre a ração ou o alimento do pet para montar o plano de refeições.' : 'Adicione os horários e as quantidades orientadas pelo veterinário ou pela embalagem.'}
                </Text>
              ) : null}
              {refeicoes.map((r, i) => {
                const autor = r.servida ? porQuem(r.servida) : null
                const titulo = `${r.plano.horario} · ${r.alimento?.nome ?? 'Alimento'}`
                return (
                  <View key={r.plano.id} style={[estilos.refeicao, i > 0 && estilos.divisoria]}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Editar a refeição das ${r.plano.horario}`} disabled={somenteLeitura} onPress={() => ir('/pet/[id]/alimentacao/refeicao', { refeicao: r.plano.id })} style={estilos.flex}>
                      <Text style={estilos.refeicaoTitulo} numberOfLines={1}>{titulo}</Text>
                      <Text style={estilos.sub} numberOfLines={2}>
                        {formatarQuantidade(r.plano.quantidade, r.plano.unidade)}
                        {r.plano.observacao ? ` · ${r.plano.observacao}` : ''}
                      </Text>
                      {r.servida ? (
                        <Text style={estilos.feito}>
                          Servida às {horaDe(r.servida.servida_em)}
                          {autor ? ` por ${autor}` : ''}
                          {rotuloComeu(r.servida.comeu) ? ` · ${rotuloComeu(r.servida.comeu)!.toLocaleLowerCase('pt-BR')}` : ''}
                        </Text>
                      ) : r.atrasada ? (
                        <Text style={estilos.atrasada}>Ainda não foi marcada</Text>
                      ) : null}
                    </Pressable>
                    {r.servida ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Refeição das ${r.plano.horario} servida. Abrir opções`} hitSlop={8} onPress={() => opcoesDaServida(r.servida!, titulo)} style={[estilos.botao, estilos.botaoFeito]}>
                        <Icone nome="check" size={16} cor={colors.white} espessura={2.4} />
                      </Pressable>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Marcar a refeição das ${r.plano.horario} como servida`}
                        disabled={somenteLeitura || servindo != null}
                        onPress={() => servir(r)}
                        style={({ pressed }) => [estilos.botao, pressed && { opacity: 0.7 }]}
                      >
                        {servindo === r.plano.id ? <ActivityIndicator size="small" color={colors.black} /> : <Text style={estilos.botaoTexto}>Servi</Text>}
                      </Pressable>
                    )}
                  </View>
                )
              })}
            </View>

            <View style={estilos.bloco}>
              <View style={estilos.blocoTopo}>
                <View style={estilos.flex}>
                  <Text style={estilos.secao}>Petiscos de hoje</Text>
                  <Text style={estilos.sub}>{petiscos.length === 0 ? 'Nenhum registrado' : `${petiscos.length} ${petiscos.length === 1 ? 'registro' : 'registros'}`}</Text>
                </View>
                {somenteLeitura ? null : (
                  <Pressable accessibilityRole="button" accessibilityLabel="Registrar um petisco" hitSlop={10} onPress={() => setPetisco({ nome: '', quantidade: '' })}>
                    <Text style={estilos.acao}>Dei um petisco</Text>
                  </Pressable>
                )}
              </View>
              {petiscos.map((s, i) => {
                const autor = porQuem(s)
                return (
                  <Pressable key={s.id} accessibilityRole="button" accessibilityHint={somenteLeitura ? undefined : 'Segure para apagar'} onLongPress={() => apagarPetisco(s)} style={[estilos.petisco, i > 0 && estilos.divisoria]}>
                    <Text style={estilos.refeicaoTitulo} numberOfLines={1}>{s.alimento_nome}</Text>
                    <Text style={estilos.sub}>
                      {[horaDe(s.servida_em), formatarQuantidade(s.quantidade, s.unidade), autor].filter(Boolean).join(' · ')}
                    </Text>
                  </Pressable>
                )
              })}
            </View>

            <View style={estilos.bloco}>
              <View style={estilos.blocoTopo}>
                <Text style={[estilos.secao, estilos.flex]}>Ração e alimentos</Text>
                {somenteLeitura ? null : (
                  <Pressable accessibilityRole="button" accessibilityLabel="Cadastrar ração ou alimento" hitSlop={10} onPress={() => ir('/pet/[id]/alimentacao/alimento')}>
                    <Text style={estilos.acao}>Cadastrar</Text>
                  </Pressable>
                )}
              </View>
              {dados.alimentos.length === 0 ? <Text style={estilos.sub}>Nenhum alimento cadastrado.</Text> : null}
              {dados.alimentos.map((a, i) => {
                const previsao = previsaoRacao(a.estoque_g, consumoDiarioG(dados.plano, a.id), hoje)
                return (
                <Tocavel key={a.id} accessibilityRole="button" disabled={somenteLeitura} onPress={() => ir('/pet/[id]/alimentacao/alimento', { alimento: a.id })} style={[estilos.alimento, i > 0 && estilos.divisoria]}>
                  <View style={estilos.flex}>
                    <Text style={estilos.refeicaoTitulo} numberOfLines={1}>{a.nome}</Text>
                    <Text style={estilos.sub} numberOfLines={1}>
                      {[rotuloTipoAlimento(a.tipo), a.marca, a.embalagem_g ? `embalagem de ${String(a.embalagem_g / 1000).replace('.', ',')} kg` : null].filter(Boolean).join(' · ')}
                    </Text>
                    {a.estoque_g != null ? (
                      <Text style={previsao?.baixo ? estilos.atrasada : estilos.sub} numberOfLines={2}>
                        {`Em casa: ${formatarPeso(a.estoque_g)}`}
                        {previsao ? ` · ${textoPrevisaoRacao(previsao)}` : ''}
                        {previsao?.baixo ? ' · hora de comprar' : ''}
                      </Text>
                    ) : null}
                  </View>
                  <Icone nome="seta" size={16} cor={colors.textMuted} />
                </Tocavel>
                )
              })}
              {dados.alimentos.length >= 2 || dados.transicao ? (
                <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/alimentacao/transicao')} style={[estilos.alimento, estilos.divisoria]}>
                  <View style={estilos.flex}>
                    <Text style={estilos.refeicaoTitulo}>Troca de ração</Text>
                    <Text style={estilos.sub}>{textoTroca(dados.transicao, hoje)}</Text>
                  </View>
                  <Icone nome="seta" size={16} cor={colors.textMuted} />
                </Pressable>
              ) : null}
            </View>

            <Text style={estilos.aviso}>{AVISO_ALIMENTACAO}</Text>
          </>
        ) : null}
      </ScrollView>

      <Modal visible={petisco != null} transparent animationType="fade" onRequestClose={() => setPetisco(null)}>
        <KeyboardAvoidingView style={estilos.fundoModal} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={estilos.folha}>
            <Text style={estilos.folhaTitulo}>Petisco de agora</Text>
            {dados?.restricoes.length ? <Text style={estilos.atrasada}>Não pode comer: {textoRestricoes(dados.restricoes)}</Text> : null}
            <TextInput value={petisco?.nome ?? ''} onChangeText={(nome) => setPetisco((p) => (p ? { ...p, nome } : p))} placeholder="Qual petisco? Ex.: bifinho" placeholderTextColor={colors.textMuted} accessibilityLabel="Nome do petisco" maxLength={80} autoFocus style={estilos.entrada} />
            <TextInput value={petisco?.quantidade ?? ''} onChangeText={(quantidade) => setPetisco((p) => (p ? { ...p, quantidade } : p))} placeholder="Quantas unidades (opcional)" placeholderTextColor={colors.textMuted} accessibilityLabel="Quantas unidades" keyboardType="decimal-pad" maxLength={5} style={estilos.entrada} />
            <BotaoPrimario titulo="Registrar" carregando={salvandoPetisco} onPress={salvarPetisco} />
            <Pressable accessibilityRole="button" onPress={() => setPetisco(null)} hitSlop={8}>
              <Text style={estilos.cancelar}>Cancelar</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 24, paddingBottom: 32, gap: 12 },
  centro: { paddingVertical: 48, alignItems: 'center' },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 40 },
  restricoes: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.warningSurface, borderRadius: 24, padding: 16 },
  restricoesVazio: { backgroundColor: colors.surface },
  restricoesTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  restricoesTexto: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.text, marginTop: 2 },
  bloco: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18, gap: 8 },
  blocoTopo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  barra: { height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden', marginTop: 8, marginBottom: 4 },
  barraCheia: { height: 8, borderRadius: 4, backgroundColor: colors.primaryDeep },
  barraAcima: { backgroundColor: colors.warningText },
  secao: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  acao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  refeicao: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  refeicaoTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  feito: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.successText, marginTop: 2 },
  atrasada: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.warningText, marginTop: 2 },
  botao: { minWidth: 72, height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  botaoFeito: { backgroundColor: colors.black },
  botaoTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  petisco: { paddingVertical: 10 },
  alimento: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: 48 },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
  fundoModal: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  folha: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 36, gap: 12 },
  folhaTitulo: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
  entrada: { height: 52, borderRadius: 20, paddingHorizontal: 16, backgroundColor: colors.background, fontFamily: fontFamily.medium, fontSize: 15, color: colors.black },
  cancelar: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
})
