import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Surgir } from '../../../../src/components/Animacoes'
import { Apoio, Aviso, BotaoLinha, Destaque, Etiqueta, Linha, Lista, SecaoRotulo } from '../../../../src/components/Design'
import { AvisoOffline } from '../../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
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
            {dieta ? (
              <Surgir>
                <Destaque
                  rotulo={dieta.dieta_terapeutica ? `DIETA ${dieta.dieta_terapeutica.toLocaleUpperCase('pt-BR')}` : rotuloAbordagem(dieta.abordagem).toLocaleUpperCase('pt-BR')}
                  valor={dieta.kcal_dia ? `${calorias?.kcal ?? 0} de ${dieta.kcal_dia} kcal` : `por ${dieta.profissional}`}
                  barra={dieta.kcal_dia ? Math.min(100, meta?.porcentagem ?? 0) : undefined}
                  etiqueta={
                    revisaoVencida(dieta, hoje)
                      ? { texto: 'Revisar', tom: 'atencao' }
                      : meta
                        ? { texto: TEXTO_SITUACAO[meta.situacao], tom: meta.situacao === 'acima' ? 'atencao' : meta.situacao === 'na_meta' ? 'ok' : 'neutro' }
                        : undefined
                  }
                  sub={[
                    dieta.kcal_dia ? `Meta de ${dieta.profissional}` : null,
                    calorias?.semDado ? `${calorias.semDado} ${calorias.semDado === 1 ? 'item' : 'itens'} sem calorias cadastradas` : null,
                    revisaoVencida(dieta, hoje) ? 'Hora de revisar a dieta com o profissional' : null,
                  ].filter(Boolean).join(' · ') || null}
                  onPress={() => ir('/pet/[id]/alimentacao/dieta')}
                />
              </Surgir>
            ) : null}

            {dados.restricoes.length ? (
              <Aviso titulo="Não pode comer" sub={textoRestricoes(dados.restricoes)} tom="atencao" acao="Ver" onAcao={() => ir('/pet/[id]/alimentacao/restricoes')} />
            ) : null}

            <Surgir indice={1} style={estilos.grupo}>
              <SecaoRotulo texto={`REFEIÇÕES DE HOJE · ${resumoDoDia(refeicoes).toLocaleUpperCase('pt-BR')}`} />
              <Lista>
                {refeicoes.map((r) => {
                  const autor = r.servida ? porQuem(r.servida) : null
                  const titulo = `${r.plano.horario} · ${r.alimento?.nome ?? 'Alimento'}`
                  const comeu = r.servida ? rotuloComeu(r.servida.comeu) : null
                  return (
                    <Linha
                      key={r.plano.id}
                      marcado={Boolean(r.servida)}
                      titulo={titulo}
                      sub={
                        r.servida
                          ? [`Servida às ${horaDe(r.servida.servida_em)}${autor ? ` por ${autor}` : ''}`, comeu?.toLocaleLowerCase('pt-BR')].filter(Boolean).join(' · ')
                          : [formatarQuantidade(r.plano.quantidade, r.plano.unidade), r.plano.observacao, r.atrasada ? 'ainda não marcada' : null].filter(Boolean).join(' · ')
                      }
                      direita={
                        r.servida || somenteLeitura ? null : (
                          <BotaoLinha texto={servindo === r.plano.id ? '…' : 'Servi'} desabilitado={servindo != null} onPress={() => servir(r)} />
                        )
                      }
                      rotuloAcessivel={r.servida ? `Refeição das ${r.plano.horario} servida. Abrir opções` : `Editar a refeição das ${r.plano.horario}`}
                      onPress={somenteLeitura ? undefined : r.servida ? () => opcoesDaServida(r.servida!, titulo) : () => ir('/pet/[id]/alimentacao/refeicao', { refeicao: r.plano.id })}
                    />
                  )
                })}
                {refeicoes.length === 0 ? (
                  <Linha
                    titulo={dados.alimentos.length === 0 ? 'Cadastre a ração primeiro' : 'Nenhuma refeição no plano'}
                    sub={dados.alimentos.length === 0 ? 'Com ela o app monta o plano de refeições.' : 'Adicione os horários e as quantidades do veterinário ou da embalagem.'}
                  />
                ) : null}
                {somenteLeitura || dados.alimentos.length === 0 ? null : (
                  <Linha titulo="Adicionar refeição" sub={total ? `Plano de ${total} por dia` : null} icone="relogio" tom="dia" onPress={() => ir('/pet/[id]/alimentacao/refeicao')} />
                )}
              </Lista>
            </Surgir>

            <Surgir indice={2} style={estilos.grupo}>
              <SecaoRotulo texto="PETISCOS DE HOJE" />
              <Lista>
                {petiscos.map((s) => (
                  <Pressable key={s.id} accessibilityRole="button" accessibilityHint={somenteLeitura ? undefined : 'Segure para apagar'} onLongPress={() => apagarPetisco(s)}>
                    <Linha titulo={s.alimento_nome} sub={[horaDe(s.servida_em), formatarQuantidade(s.quantidade, s.unidade), porQuem(s)].filter(Boolean).join(' · ')} />
                  </Pressable>
                ))}
                {somenteLeitura ? (
                  petiscos.length === 0 ? <Linha titulo="Nenhum petisco hoje" /> : null
                ) : (
                  <Linha titulo="Dei um petisco" sub={petiscos.length === 0 ? 'Nenhum registrado hoje' : null} icone="pata" tom="dia" onPress={() => setPetisco({ nome: '', quantidade: '' })} />
                )}
              </Lista>
            </Surgir>

            <Lista>
              <Linha
                titulo="Posso dar isso?"
                sub="Busque um alimento: seguro, com moderação ou tóxico"
                icone="busca"
                tom="azul"
                rotuloAcessivel="Posso dar isso? Consultar se um alimento é seguro"
                onPress={() => router.push({ pathname: '/alimentacao/consultor', params: { pet: pet.id } })}
              />
              {dieta ? null : (
                <Linha titulo="Dieta do veterinário" sub="Meta de calorias ou dieta terapêutica do profissional" icone="documento" tom="azul" onPress={() => ir('/pet/[id]/alimentacao/dieta')} />
              )}
              {dados.restricoes.length ? null : (
                <Linha titulo="Restrições alimentares" sub="Alergias e o que o veterinário proibiu" icone="alerta" tom="atencao" onPress={() => ir('/pet/[id]/alimentacao/restricoes')} />
              )}
            </Lista>

            <View style={estilos.grupo}>
              <SecaoRotulo texto="RAÇÃO E ALIMENTOS" />
              <Lista>
                {dados.alimentos.map((a) => {
                  const previsao = previsaoRacao(a.estoque_g, consumoDiarioG(dados.plano, a.id), hoje)
                  const detalhe = [rotuloTipoAlimento(a.tipo), a.marca, a.embalagem_g ? `embalagem de ${String(a.embalagem_g / 1000).replace('.', ',')} kg` : null].filter(Boolean).join(' · ')
                  const estoque = a.estoque_g != null ? `Em casa: ${formatarPeso(a.estoque_g)}${previsao ? ` · ${textoPrevisaoRacao(previsao)}` : ''}` : null
                  return (
                    <Linha
                      key={a.id}
                      titulo={a.nome}
                      sub={[detalhe, estoque].filter(Boolean).join('\n') || null}
                      icone="tigela"
                      tom="dia"
                      direita={previsao?.baixo ? <Etiqueta texto="Comprar" tom="atencao" /> : undefined}
                      onPress={somenteLeitura ? undefined : () => ir('/pet/[id]/alimentacao/alimento', { alimento: a.id })}
                    />
                  )
                })}
                {dados.alimentos.length >= 2 || dados.transicao ? (
                  <Linha titulo="Troca de ração" sub={textoTroca(dados.transicao, hoje)} icone="relogio" tom="dia" onPress={() => ir('/pet/[id]/alimentacao/transicao')} />
                ) : null}
                {somenteLeitura ? (dados.alimentos.length === 0 ? <Linha titulo="Nenhum alimento cadastrado" /> : null) : (
                  <Linha titulo="Cadastrar ração ou alimento" icone="tigela" tom="neutro" onPress={() => ir('/pet/[id]/alimentacao/alimento')} />
                )}
              </Lista>
            </View>

            <Apoio texto={AVISO_ALIMENTACAO} />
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
  conteudo: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 14 },
  centro: { paddingVertical: 48, alignItems: 'center' },
  grupo: { gap: 8 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 40 },
  atrasada: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.warningText, marginTop: 2 },
  fundoModal: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  folha: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 36, gap: 12 },
  folhaTitulo: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
  entrada: { height: 52, borderRadius: 20, paddingHorizontal: 16, backgroundColor: colors.background, fontFamily: fontFamily.medium, fontSize: 15, color: colors.black },
  cancelar: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
})
