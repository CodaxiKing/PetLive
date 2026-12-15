import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { BarraProgresso, Surgir, Tocavel } from '../../../src/components/Animacoes'
import { AvisoOffline } from '../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { Icone } from '../../../src/components/Icone'
import { reais } from '../../../src/despesas/despesas'
import { mensagemDeErro } from '../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../src/lib/erros'
import { sincronizarDoses } from '../../../src/notificacoes/doses'
import { usePets } from '../../../src/pets/PetsProvider'
import { useLimitesPlano } from '../../../src/premium/useLimitesPlano'
import { concluido, confirmarDose, horaDaDose, hojeIso, type DoseHoje } from '../../../src/remedios/doses'
import { useRemedios } from '../../../src/remedios/RemediosProvider'
import {
  AVISO_SUPLEMENTO,
  CATEGORIAS_SUPLEMENTO,
  custoMensalCentavos,
  estoqueReposto,
  formatarQuantidade,
  fracaoEstoque,
  previsaoEstoque,
  textoEstoque,
  textoPrevisao,
} from '../../../src/remedios/suplementos'
import { carregarSuplementos, encerrarSuplemento, gravarEstoque, urlsFotosEmbalagem } from '../../../src/remedios/suplementosDados'
import type { Remedio } from '../../../src/remedios/types'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'

/** 'YYYY-MM-DD' -> 'DD/MM'. */
const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/**
 * Suplementos do pet, por categoria: doses do dia com o Dei, estoque com
 * previsão de término e reposição. Os suplementos são remédios do tipo
 * 'suplemento', então lembretes, notificação e widget já valem para eles.
 */
export default function TelaSuplementos() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const { recarregar: recarregarRemedios } = useRemedios()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [lista, setLista] = useState<Remedio[] | null>(null)
  const [doses, setDoses] = useState<DoseHoje[]>([])
  const [fotos, setFotos] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string | null>(null)
  const [salvandoDose, setSalvandoDose] = useState<string | null>(null)
  const [repondo, setRepondo] = useState<Remedio | null>(null)
  const [quantidade, setQuantidade] = useState('')
  const [salvandoEstoque, setSalvandoEstoque] = useState(false)

  const carregar = useCallback(async () => {
    if (!id) return
    try {
      const dados = await carregarSuplementos(id)
      setLista(dados.lista)
      setDoses(dados.doses)
      setErro(null)
      const caminhos = dados.lista.flatMap((s) => (s.foto_path ? [s.foto_path] : []))
      urlsFotosEmbalagem(caminhos).then(setFotos, () => undefined)
    } catch (e) {
      setErro(mensagemDeErro(textoDeErro(e)))
    }
  }, [id])

  useFocusEffect(
    useCallback(() => {
      carregar()
    }, [carregar]),
  )

  if (!pet) return <View style={estilos.tela} />

  const hoje = hojeIso()
  const emUso = (lista ?? []).filter((s) => s.ativo && !concluido(s))
  const encerrados = (lista ?? []).filter(concluido)
  const grupos = CATEGORIAS_SUPLEMENTO.map((c) => ({ ...c, itens: emUso.filter((s) => s.categoria === c.valor) })).filter((g) => g.itens.length > 0)
  const semCategoria = emUso.filter((s) => !CATEGORIAS_SUPLEMENTO.some((c) => c.valor === s.categoria))
  if (semCategoria.length > 0) grupos.push({ valor: 'suporte', rotulo: 'Outros', exemplo: '', itens: semCategoria })
  const totalMes = emUso.reduce((soma, s) => soma + (custoMensalCentavos(s) ?? 0), 0)

  const abrirNovo = () => router.push({ pathname: '/pet/[id]/suplemento/novo', params: { id: pet.id } })

  async function dei(dose: DoseHoje) {
    setSalvandoDose(dose.id)
    try {
      await confirmarDose(dose.id)
      // Dose dada antes da hora: a notificação dela não toca mais.
      sincronizarDoses().catch(() => undefined)
    } catch (e) {
      const msg = textoDeErro(e)
      // Guarda compartilhada: "já marcou" quer dizer que outra pessoa deu esta dose.
      Alert.alert(msg.includes('já marcou') ? 'Dose já dada' : 'Não deu para confirmar', mensagemDeErro(msg))
    } finally {
      // O estoque baixa no servidor: recarrega para mostrar o número certo.
      await carregar()
      setSalvandoDose(null)
    }
  }

  function abrirReposicao(s: Remedio) {
    setQuantidade(s.embalagem_qtd != null ? formatarQuantidade(s.embalagem_qtd) : '')
    setRepondo(s)
  }

  async function repor() {
    if (!repondo) return
    const novo = estoqueReposto(repondo.estoque_atual, quantidade)
    if (novo == null) return Alert.alert('Quantidade inválida', 'Digite quanto entrou no estoque, como 60 ou 30,5.')
    setSalvandoEstoque(true)
    try {
      await gravarEstoque(repondo.id, novo)
      setRepondo(null)
      await carregar()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvandoEstoque(false)
    }
  }

  function confirmarEncerrar(s: Remedio) {
    Alert.alert(`Parar de dar ${s.nome}?`, 'Os lembretes param e o histórico de doses continua guardado. Converse com o veterinário antes de interromper um suplemento que ele indicou.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Parar',
        style: 'destructive',
        onPress: async () => {
          try {
            await encerrarSuplemento(s.id)
            await Promise.all([carregar(), recarregarRemedios()])
          } catch (e) {
            Alert.alert('Não deu para encerrar', mensagemDeErro(textoDeErro(e)))
          }
        },
      },
    ])
  }

  function cartao(s: Remedio, indice: number) {
    const doDia = doses.filter((d) => d.medication_id === s.id)
    const previsao = previsaoEstoque(s, hoje)
    const fracao = fracaoEstoque(s)
    const estoque = textoEstoque(s)
    const mensal = custoMensalCentavos(s)
    const foto = s.foto_path ? fotos[s.foto_path] : undefined
    return (
      <Surgir key={s.id} indice={indice}>
        <View style={estilos.cartao}>
          <View style={estilos.cartaoTopo}>
            {foto ? (
              <Image source={{ uri: foto }} style={estilos.foto} accessibilityLabel={`Embalagem de ${s.nome}`} />
            ) : (
              <View style={estilos.icone}>
                <Icone nome="frasco" size={22} cor={colors.premiumText} />
              </View>
            )}
            <View style={estilos.flex}>
              <Text style={estilos.nome} numberOfLines={1}>{s.nome}</Text>
              <Text style={estilos.sub} numberOfLines={1}>{[s.dose, s.frequencia].filter(Boolean).join(' · ')}</Text>
              {s.prescrito_por ? <Text style={estilos.sub} numberOfLines={1}>Indicado por {s.prescrito_por}</Text> : null}
            </View>
            {somenteLeitura ? null : (
              <Pressable accessibilityRole="button" accessibilityLabel={`Parar de dar ${s.nome}`} hitSlop={10} onPress={() => confirmarEncerrar(s)}>
                <Text style={estilos.parar}>Parar</Text>
              </Pressable>
            )}
          </View>

          {s.inicio > hoje ? <Text style={estilos.sub}>Começa em {diaMes(s.inicio)}</Text> : null}

          {doDia.length > 0 ? (
            <View style={estilos.doses}>
              {doDia.map((d) => {
                const dada = d.confirmada_em != null
                const hora = horaDaDose(d.prevista_para)
                return (
                  <Pressable
                    key={d.id}
                    accessibilityRole="button"
                    accessibilityLabel={dada ? `Dose das ${hora} já dada` : `Marcar a dose das ${hora} como dada`}
                    disabled={dada || salvandoDose != null || somenteLeitura}
                    onPress={() => dei(d)}
                    style={({ pressed }) => [estilos.dose, dada && estilos.doseDada, pressed && { opacity: 0.7 }]}
                  >
                    {salvandoDose === d.id ? <ActivityIndicator size="small" color={colors.black} /> : dada ? <Icone nome="check" size={16} cor={colors.white} espessura={2.4} /> : null}
                    <Text style={[estilos.doseTexto, dada && estilos.doseTextoDada]}>{dada ? `${hora} dado` : `${hora} · Dei`}</Text>
                  </Pressable>
                )
              })}
            </View>
          ) : null}

          {estoque ? (
            <View style={[estilos.estoque, previsao?.baixo ? estilos.estoqueBaixo : null]}>
              <View style={estilos.estoqueTopo}>
                <Text style={estilos.estoqueTitulo}>{estoque}</Text>
                {somenteLeitura ? null : (
                  <Tocavel accessibilityRole="button" accessibilityLabel={`Repor o estoque de ${s.nome}`} onPress={() => abrirReposicao(s)} style={estilos.repor}>
                    <Text style={estilos.reporTexto}>Repor</Text>
                  </Tocavel>
                )}
              </View>
              {fracao != null ? <BarraProgresso fracao={fracao} cor={previsao?.baixo ? colors.orange : colors.successText} fundo={colors.white} /> : null}
              {previsao ? (
                <Text style={[estilos.previsao, previsao.baixo ? estilos.previsaoBaixa : null]}>
                  {textoPrevisao(previsao)}
                  {previsao.dias > 0 ? ` · até ${diaMes(previsao.ultimoDia)}` : ''}
                  {previsao.baixo && !previsao.acabou ? ' · hora de repor' : ''}
                </Text>
              ) : null}
              {mensal != null ? <Text style={estilos.custo}>Cerca de {reais(mensal)} por mês</Text> : null}
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Efeitos, resultados e custo de ${s.nome}`}
            onPress={() => router.push({ pathname: '/pet/[id]/suplemento/[suplemento]', params: { id: s.pet_id, suplemento: s.id } })}
            style={estilos.linkObs}
          >
            <Text style={estilos.linkObsTexto}>Efeitos, resultados e custo</Text>
            <Icone nome="seta" size={14} cor={colors.primaryDeep} />
          </Pressable>
        </View>
      </Surgir>
    )
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda subtitulo={pet.nome} titulo="Suplementos" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <AvisoOffline />

        {lista == null && !erro ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : null}
        {erro && lista == null ? <Text style={estilos.erro}>{erro}</Text> : null}

        {lista != null && emUso.length === 0 && encerrados.length === 0 ? (
          <View style={estilos.centro}>
            <Text style={estilos.vazioTitulo}>Nenhum suplemento ainda</Text>
            <Text style={estilos.vazioTexto}>Cadastre o que o veterinário indicou para receber os lembretes e saber quando a embalagem vai acabar.</Text>
          </View>
        ) : null}

        {totalMes > 0 ? (
          <View style={estilos.total}>
            <Text style={estilos.totalRotulo}>Suplementos em uso</Text>
            <Text style={estilos.totalValor}>{reais(totalMes)} por mês</Text>
          </View>
        ) : null}

        {grupos.map((g) => (
          <View key={g.rotulo} style={estilos.grupo}>
            <Text style={estilos.secao}>{g.rotulo}</Text>
            {g.itens.map(cartao)}
          </View>
        ))}

        {encerrados.length > 0 ? (
          <View style={estilos.grupo}>
            <Text style={estilos.secao}>Encerrados</Text>
            <View style={estilos.encerrados}>
              {encerrados.map((s, i) => (
                <View key={s.id} style={[estilos.encerrado, i > 0 && estilos.divisoria]}>
                  <Text style={estilos.encerradoNome} numberOfLines={1}>{s.nome}</Text>
                  <Text style={estilos.sub} numberOfLines={1}>{[s.dose, s.frequencia].filter(Boolean).join(' · ')}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {lista != null ? <Text style={estilos.aviso}>{AVISO_SUPLEMENTO}</Text> : null}
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Adicionar suplemento" desabilitado={somenteLeitura} icone={<Text style={estilos.maisCta}>+</Text>} onPress={abrirNovo} />
      </View>

      <Modal visible={repondo != null} transparent animationType="fade" onRequestClose={() => setRepondo(null)}>
        <KeyboardAvoidingView style={estilos.fundoModal} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={estilos.folha}>
            <Text style={estilos.folhaTitulo}>Repor {repondo?.nome}</Text>
            <Text style={estilos.sub}>
              Quanto entrou no estoque, em {repondo?.estoque_unidade ?? 'unidades'}? O valor é somado ao que ainda tem
              {repondo?.estoque_atual != null ? ` (${formatarQuantidade(repondo.estoque_atual)})` : ''}.
            </Text>
            <TextInput
              value={quantidade}
              onChangeText={setQuantidade}
              placeholder="Ex.: 60"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="Quantidade que entrou no estoque"
              keyboardType="decimal-pad"
              maxLength={9}
              autoFocus
              style={estilos.entrada}
            />
            <BotaoPrimario titulo="Somar ao estoque" carregando={salvandoEstoque} onPress={repor} />
            <Pressable accessibilityRole="button" onPress={() => setRepondo(null)} hitSlop={8}>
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
  conteudo: { paddingHorizontal: 24, paddingBottom: 24, gap: 14 },
  centro: { paddingVertical: 48, alignItems: 'center', gap: 6 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 40 },
  vazioTitulo: { fontFamily: fontFamily.bold, fontSize: 17, color: colors.black },
  vazioTexto: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21, color: colors.textMuted, textAlign: 'center', paddingHorizontal: 12 },
  total: { backgroundColor: colors.premiumSurface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  totalRotulo: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.premiumText },
  totalValor: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  grupo: { gap: 10 },
  secao: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black, marginHorizontal: 4 },
  cartao: { backgroundColor: colors.surface, borderRadius: 28, padding: 16, gap: 12 },
  cartaoTopo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icone: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.premiumSurface, alignItems: 'center', justifyContent: 'center' },
  foto: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.disabled },
  nome: { fontFamily: fontFamily.bold, fontSize: 17, color: colors.black },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  parar: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.danger },
  doses: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dose: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.primary },
  doseDada: { backgroundColor: colors.black },
  doseTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  doseTextoDada: { color: colors.white },
  estoque: { backgroundColor: colors.successSurface, borderRadius: 20, padding: 14, gap: 8 },
  estoqueBaixo: { backgroundColor: colors.warningSurface },
  estoqueTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  estoqueTitulo: { flexShrink: 1, fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  repor: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 18, backgroundColor: colors.white },
  reporTexto: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.black },
  previsao: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.successText },
  previsaoBaixa: { color: colors.warningText },
  linkObs: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  linkObsTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  custo: { fontFamily: fontFamily.regular, fontSize: 12, color: colors.text },
  encerrados: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18 },
  encerrado: { paddingVertical: 12 },
  encerradoNome: { fontFamily: fontFamily.semiBold, fontSize: 15, color: colors.black },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted },
  rodape: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 28 },
  maisCta: { fontFamily: fontFamily.regular, fontSize: 28, lineHeight: 32, color: colors.black },
  fundoModal: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  folha: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 36, gap: 12 },
  folhaTitulo: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
  entrada: { fontFamily: fontFamily.semiBold, fontSize: 24, color: colors.black, backgroundColor: colors.primarySurface, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 12 },
  cancelar: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
})
