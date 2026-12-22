import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { BarraProgresso, Surgir } from '../../../src/components/Animacoes'
import { alturaRodape, Apoio, BotaoLinha, Etiqueta, Linha, Lista, RodapeFixo, SecaoRotulo, TextoFim } from '../../../src/components/Design'
import { AvisoOffline } from '../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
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
 * Suplementos do pet (redesenho, canvas "Suplementos"): doses do dia com o
 * Dei, a lista em uso com quantos dias o estoque dura e, ao tocar, a folha
 * com efeitos, reposição e parar. Os suplementos são remédios do tipo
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
  // Folha de ações do suplemento tocado na lista.
  const [aberto, setAberto] = useState<Remedio | null>(null)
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
  const categoria = (s: Remedio) => CATEGORIAS_SUPLEMENTO.find((c) => c.valor === s.categoria)?.rotulo ?? null
  const porId = new Map((lista ?? []).map((s) => [s.id, s]))
  const dosesDoDia = [...doses].sort((a, b) => a.prevista_para.localeCompare(b.prevista_para))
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

  function linha(s: Remedio) {
    const previsao = previsaoEstoque(s, hoje)
    const foto = s.foto_path ? fotos[s.foto_path] : undefined
    const fim =
      s.inicio > hoje ? (
        <Etiqueta texto={`Começa ${diaMes(s.inicio)}`} tom="azul" />
      ) : previsao ? (
        previsao.baixo ? (
          <Etiqueta texto={previsao.acabou ? 'Acabou' : `${previsao.dias} ${previsao.dias === 1 ? 'dia' : 'dias'}`} tom="atencao" />
        ) : (
          <TextoFim texto={`${previsao.dias} dias`} />
        )
      ) : undefined
    return (
      <Linha
        key={s.id}
        titulo={s.nome}
        sub={[categoria(s), s.dose, s.frequencia].filter(Boolean).join(' · ') || null}
        esquerda={foto ? <Image source={{ uri: foto }} style={estilos.foto} accessibilityLabel={`Embalagem de ${s.nome}`} /> : undefined}
        icone="frasco"
        tom="roxo"
        direita={fim}
        onPress={() => setAberto(s)}
      />
    )
  }

  function irPara(acao: 'efeitos' | 'repor' | 'parar') {
    const s = aberto
    setAberto(null)
    if (!s) return
    if (acao === 'efeitos') router.push({ pathname: '/pet/[id]/suplemento/[suplemento]', params: { id: s.pet_id, suplemento: s.id } })
    else if (acao === 'repor') abrirReposicao(s)
    else confirmarEncerrar(s)
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="capsula" subtitulo={pet.nome} titulo="Suplementos" />
      <ScrollView contentContainerStyle={[estilos.conteudo, { paddingBottom: alturaRodape() + 12 }]} showsVerticalScrollIndicator={false}>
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

        {dosesDoDia.length > 0 ? (
          <Surgir style={estilos.grupo}>
            <SecaoRotulo texto="Doses de hoje" />
            <Lista>
              {dosesDoDia.map((d) => {
                const dada = d.confirmada_em != null
                const hora = horaDaDose(d.prevista_para)
                const sup = porId.get(d.medication_id)
                return (
                  <Linha
                    key={d.id}
                    marcado={dada}
                    titulo={`${sup?.nome ?? 'Suplemento'} · ${hora}`}
                    sub={dada ? 'Dose dada' : sup?.dose || null}
                    direita={
                      dada || somenteLeitura ? null : (
                        <BotaoLinha texto={salvandoDose === d.id ? '…' : 'Dei'} desabilitado={salvandoDose != null} onPress={() => dei(d)} />
                      )
                    }
                    rotuloAcessivel={dada ? `Dose das ${hora} já dada` : `Marcar a dose das ${hora} como dada`}
                  />
                )
              })}
            </Lista>
          </Surgir>
        ) : null}

        {emUso.length > 0 ? (
          <Surgir indice={1} style={estilos.grupo}>
            <SecaoRotulo texto="Em uso" />
            <Lista>{emUso.map(linha)}</Lista>
          </Surgir>
        ) : null}

        {totalMes > 0 ? (
          <Lista>
            <Linha titulo="Gasto com suplementos" sub="Pelo preço e o tamanho das embalagens" icone="sacola" tom="roxo" direita={<TextoFim texto={`${reais(totalMes)}/mês`} />} />
          </Lista>
        ) : null}

        {encerrados.length > 0 ? (
          <Surgir indice={2} style={estilos.grupo}>
            <SecaoRotulo texto="Encerrados" />
            <Lista>
              {encerrados.map((s) => (
                <Linha key={s.id} titulo={s.nome} sub={[s.dose, s.frequencia].filter(Boolean).join(' · ') || null} direita={<Etiqueta texto="Encerrado" tom="neutro" />} />
              ))}
            </Lista>
          </Surgir>
        ) : null}

        {lista != null ? <Apoio texto={AVISO_SUPLEMENTO} /> : null}
      </ScrollView>

      <RodapeFixo titulo="Adicionar suplemento" desabilitado={somenteLeitura} onPress={abrirNovo} />

      {/* Ações do suplemento tocado: o que antes ficava no cartão. */}
      <Modal visible={aberto != null} transparent animationType="fade" onRequestClose={() => setAberto(null)}>
        <Pressable style={estilos.fundoModal} onPress={() => setAberto(null)} accessibilityLabel="Fechar">
          <View style={estilos.folha}>
            <Text style={estilos.folhaTitulo}>{aberto?.nome}</Text>
            {aberto ? (
              <Text style={estilos.sub}>
                {[aberto.prescrito_por ? `Indicado por ${aberto.prescrito_por}` : null, textoEstoque(aberto), (() => {
                  const p = previsaoEstoque(aberto, hoje)
                  return p ? textoPrevisao(p) : null
                })(), custoMensalCentavos(aberto) != null ? `cerca de ${reais(custoMensalCentavos(aberto) ?? 0)} por mês` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            ) : null}
            {aberto && fracaoEstoque(aberto) != null ? (
              <BarraProgresso fracao={fracaoEstoque(aberto) ?? 0} cor={previsaoEstoque(aberto, hoje)?.baixo ? colors.orange : colors.successText} fundo={colors.background} />
            ) : null}
            <Lista style={estilos.folhaLista}>
              <Linha titulo="Efeitos, resultados e custo" icone="diario" tom="roxo" onPress={() => irPara('efeitos')} />
              {somenteLeitura || aberto?.estoque_atual == null ? null : <Linha titulo="Repor o estoque" icone="frasco" tom="ok" onPress={() => irPara('repor')} />}
              {somenteLeitura ? null : <Linha titulo={`Parar de dar ${aberto?.nome ?? ''}`} icone="alerta" tom="perigo" onPress={() => irPara('parar')} />}
            </Lista>
          </View>
        </Pressable>
      </Modal>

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
  conteudo: { paddingHorizontal: 20, gap: 14 },
  centro: { paddingVertical: 48, alignItems: 'center', gap: 6 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 40 },
  vazioTitulo: { fontFamily: fontFamily.bold, fontSize: 17, color: colors.black },
  vazioTexto: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21, color: colors.textMuted, textAlign: 'center', paddingHorizontal: 12 },
  grupo: { gap: 8 },
  foto: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.disabled },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  fundoModal: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  folha: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 36, gap: 12 },
  folhaLista: { backgroundColor: colors.background },
  folhaTitulo: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
  entrada: { fontFamily: fontFamily.semiBold, fontSize: 24, color: colors.black, backgroundColor: colors.primarySurface, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 12 },
  cancelar: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
})
