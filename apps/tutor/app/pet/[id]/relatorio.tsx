import { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../src/auth/AuthProvider'
import { AvisoOffline } from '../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { ControleSegmentado } from '../../../src/components/ControleSegmentado'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { mensagemDeErro } from '../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../src/lib/erros'
import { abrirPdf, compartilharPdf } from '../../../src/lib/pdf'
import { usePets } from '../../../src/pets/PetsProvider'
import { diaDoInstante } from '../../../src/saude/condicoesRegras'
import { AVISO_RELATORIO, PERIODOS_RELATORIO, htmlRelatorio, inicioDoPeriodo, relatorioTemDados, type DadosRelatorio } from '../../../src/saude/relatorioVet'
import { carregarRelatorio } from '../../../src/saude/relatorioVetDados'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** O que o relatório completo vai trazer, em linhas curtas. */
function conteudo(d: DadosRelatorio): string[] {
  const desde = inicioDoPeriodo(d.hoje, d.dias)
  const registros = d.condicoes.reduce((s, c) => s + c.registros.filter((r) => diaDoInstante(r.registrado_em) >= desde).length, 0)
  const emUso = d.tratamentos.filter((t) => t.inicio <= d.hoje && (t.fim ? t.fim >= desde : t.ativo))
  const remedios = emUso.filter((t) => t.tipo === 'remedio').length
  const suplementos = emUso.length - remedios
  const dias = d.diario.filter((r) => r.data >= desde).length
  const pesos = d.pesos.filter((p) => p.medido_em >= desde).length
  const consultas = d.consultas.filter((c) => c.realizada_em.slice(0, 10) >= desde).length
  return [
    d.condicoes.length ? `${plural(d.condicoes.length, 'condição', 'condições')}, com ${plural(registros, 'registro', 'registros')} no período` : null,
    dias ? `Diário de saúde: ${plural(dias, 'dia registrado', 'dias registrados')}` : null,
    remedios ? plural(remedios, 'remédio', 'remédios') : null,
    suplementos ? plural(suplementos, 'suplemento', 'suplementos') : null,
    pesos ? plural(pesos, 'pesagem', 'pesagens') : null,
    d.vacinas.length ? plural(d.vacinas.length, 'vacina', 'vacinas') : null,
    consultas ? plural(consultas, 'consulta', 'consultas') : null,
  ].filter((l): l is string => l != null)
}

/**
 * Relatório veterinário em PDF: o tutor escolhe o período e se quer o
 * relatório completo ou o de uma condição, e envia ou imprime. O documento
 * só reúne o que foi registrado.
 */
export default function TelaRelatorio() {
  const { id, condicao: condicaoParam } = useLocalSearchParams<{ id: string; condicao?: string }>()
  const { user } = useAuth()
  const { pets } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null

  const [periodo, setPeriodo] = useState(0)
  const [dados, setDados] = useState<DadosRelatorio | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [condicaoId, setCondicaoId] = useState<string | null>(condicaoParam ?? null)
  const [gerando, setGerando] = useState<'enviar' | 'imprimir' | null>(null)
  const ocupado = useRef(false)
  const dias = PERIODOS_RELATORIO[periodo]?.dias ?? 30

  useFocusEffect(
    useCallback(() => {
      if (!pet || !user) return
      let vivo = true
      setDados(null)
      setErro(null)
      carregarRelatorio(pet, user.id, dias).then(
        (d) => vivo && setDados(d),
        (e) => vivo && setErro(mensagemDeErro(textoDeErro(e))),
      )
      return () => {
        vivo = false
      }
      // O pet é procurado a cada render; o que importa aqui é o id dele.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pet?.id, user?.id, dias]),
  )

  if (!pet) return <View style={estilos.tela} />

  // A condição pedida na rota pode não existir mais: nesse caso sai o relatório completo.
  const escolhida = dados?.condicoes.find((c) => c.condicao.id === condicaoId) ?? null
  const temDados = dados != null && relatorioTemDados(dados, escolhida?.condicao.id)
  const linhas = dados ? conteudo(dados) : []

  async function gerar(modo: 'enviar' | 'imprimir') {
    if (!dados || ocupado.current) return
    ocupado.current = true
    setGerando(modo)
    try {
      const html = htmlRelatorio(dados, escolhida?.condicao.id)
      const resultado = await (modo === 'enviar' ? compartilharPdf(html, 'Enviar relatório em PDF') : abrirPdf(html))
      if (resultado === 'sem-modulo') Alert.alert('Atualize o app', 'O PDF precisa da versão mais nova do PetLive na loja de apps.')
      if (resultado === 'indisponivel') Alert.alert('Envio indisponível', 'Use "Imprimir ou salvar" para gerar o PDF neste aparelho.')
    } catch {
      Alert.alert('Não deu para gerar o PDF', 'Tente de novo em instantes.')
    } finally {
      ocupado.current = false
      setGerando(null)
    }
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda subtitulo={pet.nome} titulo="Relatório veterinário" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <AvisoOffline />
        <Text style={estilos.intro}>Um PDF com o que você registrou, para levar à consulta ou enviar ao veterinário.</Text>

        <Text style={estilos.secao}>Período</Text>
        <ControleSegmentado opcoes={PERIODOS_RELATORIO.map((p) => p.rotulo)} ativo={periodo} onSelecionar={setPeriodo} />

        {dados == null && !erro ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : null}
        {erro ? <Text style={estilos.erro}>{erro}</Text> : null}

        {dados && dados.condicoes.length > 0 ? (
          <>
            <Text style={estilos.secao}>O que entra</Text>
            <View style={estilos.pilulas} accessibilityRole="radiogroup">
              {[{ id: null as string | null, nome: 'Relatório completo' }, ...dados.condicoes.map((c) => ({ id: c.condicao.id as string | null, nome: `Só ${c.definicao.nome}` }))].map((o) => {
                const marcada = (escolhida?.condicao.id ?? null) === o.id
                return (
                  <Pressable key={o.id ?? 'tudo'} accessibilityRole="radio" accessibilityState={{ checked: marcada }} onPress={() => setCondicaoId(o.id)} style={[estilos.pilula, marcada && estilos.pilulaMarcada]}>
                    <Text style={[estilos.pilulaTexto, marcada && estilos.pilulaTextoMarcado]}>{o.nome}</Text>
                  </Pressable>
                )
              })}
            </View>
          </>
        ) : null}

        {dados ? (
          <View style={estilos.card}>
            {escolhida ? (
              <Text style={estilos.item}>Registros, gráficos, fotos e tratamentos ligados de {escolhida.definicao.nome}.</Text>
            ) : linhas.length > 0 ? (
              linhas.map((l) => (
                <Text key={l} style={estilos.item}>
                  • {l}
                </Text>
              ))
            ) : (
              <Text style={estilos.item}>Ainda não há registros neste período. Registre no diário, em Minha Saúde ou em Remédios para montar o relatório.</Text>
            )}
          </View>
        ) : null}

        <Text style={estilos.aviso}>{AVISO_RELATORIO} As fotos aparecem no PDF quando há internet na hora de gerar.</Text>
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Enviar PDF" carregando={gerando === 'enviar'} desabilitado={!temDados || gerando != null} onPress={() => gerar('enviar')} />
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !temDados || gerando != null }} disabled={!temDados || gerando != null} hitSlop={8} onPress={() => gerar('imprimir')} style={estilos.secundario}>
          {gerando === 'imprimir' ? <ActivityIndicator color={colors.primaryDeep} /> : <Text style={[estilos.secundarioTexto, !temDados && estilos.apagado]}>Imprimir ou salvar</Text>}
        </Pressable>
      </View>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 24, paddingBottom: 24, gap: 12 },
  intro: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  secao: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black, marginTop: 4 },
  centro: { paddingVertical: 40, alignItems: 'center' },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 24 },
  pilulas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pilula: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.disabled },
  pilulaMarcada: { backgroundColor: colors.black },
  pilulaTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pilulaTextoMarcado: { color: colors.white },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18, gap: 6 },
  item: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.text },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
  rodape: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 24, gap: 4 },
  secundario: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  secundarioTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.primaryDeep },
  apagado: { color: colors.textMuted },
})
