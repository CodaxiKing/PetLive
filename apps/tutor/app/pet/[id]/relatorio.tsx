import { PILULA, Aviso, Linha, Lista, RotuloCampo, SecaoRotulo } from '../../../src/components/Design'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../src/auth/AuthProvider'
import { AvisoOffline } from '../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { ControleSegmentado } from '../../../src/components/ControleSegmentado'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { Interruptor } from '../../../src/components/Interruptor'
import { mensagemDeErro } from '../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../src/lib/erros'
import { abrirPdf, compartilharPdf } from '../../../src/lib/pdf'
import { useEstadoPlano } from '../../../src/lib/plano'
import { usePets } from '../../../src/pets/PetsProvider'
import { diaDoInstante } from '../../../src/saude/condicoesRegras'
import { mudancasDesdeConsulta } from '../../../src/saude/preConsulta'
import { carregarOcultas, salvarOcultas } from '../../../src/saude/relatorioPreferencia'
import {
  AVISO_RELATORIO,
  PERIODOS_RELATORIO,
  SECOES_RELATORIO,
  htmlRelatorio,
  inicioDoPeriodo,
  relatorioTemDados,
  textoComparacaoConsulta,
  type ConsultaAnterior,
  type DadosRelatorio,
  type DocumentoRelatorio,
  type SecaoRelatorio,
} from '../../../src/saude/relatorioVet'
import { irParaPremium } from '../../../src/premium/convite'
import { carregarDossie, carregarPreConsulta, carregarRelatorio } from '../../../src/saude/relatorioVetDados'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'

const TIPOS = ['periodo', 'preConsulta', 'dossie'] as const
type TipoRelatorio = (typeof TIPOS)[number]

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** O que o relatório completo vai trazer, em linhas curtas. */
function conteudo(d: DadosRelatorio, ocultas: SecaoRelatorio[]): string[] {
  const tem = (s: SecaoRelatorio) => !ocultas.includes(s)
  const desde = inicioDoPeriodo(d.hoje, d.dias)
  const registros = d.condicoes.reduce((s, c) => s + c.registros.filter((r) => diaDoInstante(r.registrado_em) >= desde).length, 0)
  const emUso = d.tratamentos.filter((t) => t.inicio <= d.hoje && (t.fim ? t.fim >= desde : t.ativo))
  const remedios = emUso.filter((t) => t.tipo === 'remedio').length
  const suplementos = emUso.length - remedios
  const dias = d.diario.filter((r) => r.data >= desde).length
  const pesos = d.pesos.filter((p) => p.medido_em >= desde).length
  const consultas = d.consultas.filter((c) => c.realizada_em.slice(0, 10) >= desde).length
  return [
    tem('condicoes') && d.condicoes.length ? `${plural(d.condicoes.length, 'condição', 'condições')}, com ${plural(registros, 'registro', 'registros')} no período` : null,
    tem('diario') && dias ? `Diário de saúde: ${plural(dias, 'dia registrado', 'dias registrados')}` : null,
    tem('tratamentos') && remedios ? plural(remedios, 'remédio', 'remédios') : null,
    tem('tratamentos') && suplementos ? plural(suplementos, 'suplemento', 'suplementos') : null,
    tem('peso') && pesos ? plural(pesos, 'pesagem', 'pesagens') : null,
    tem('vacinas') && d.vacinas.length ? plural(d.vacinas.length, 'vacina', 'vacinas') : null,
    tem('consultas') && consultas ? plural(consultas, 'consulta', 'consultas') : null,
  ].filter((l): l is string => l != null)
}

/**
 * Relatório veterinário em PDF: o tutor escolhe o período e se quer o
 * relatório completo ou o de uma condição, e envia ou imprime. O pré-consulta
 * começa pelo que mudou desde a última consulta. No Premium dá para tirar
 * seções. O documento só reúne o que foi registrado.
 */
export default function TelaRelatorio() {
  const { id, condicao: condicaoParam, tipo: tipoParam } = useLocalSearchParams<{ id: string; condicao?: string; tipo?: string }>()
  const { user } = useAuth()
  const { pets } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null

  const [periodo, setPeriodo] = useState(0)
  const [tipo, setTipo] = useState<TipoRelatorio>(tipoParam === 'dossie' ? 'dossie' : 'periodo')
  const [documentos, setDocumentos] = useState<DocumentoRelatorio[] | null>(null)
  const [dados, setDados] = useState<DadosRelatorio | null>(null)
  const [consulta, setConsulta] = useState<ConsultaAnterior | null>(null)
  const [semConsulta, setSemConsulta] = useState(false)
  const plano = useEstadoPlano()
  const premium = plano.plano === 'premium'
  // O dossiê só é lido por quem tem o Premium; os outros veem o que ele traz.
  const dossieFechado = tipo === 'dossie' && !premium
  /** Null enquanto a escolha guardada não foi lida. */
  const [guardadas, setGuardadas] = useState<SecaoRelatorio[] | null>(null)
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
      setConsulta(null)
      setSemConsulta(false)
      setDocumentos(null)
      if (dossieFechado) return
      const leitura: Promise<{ dados: DadosRelatorio; consulta: ConsultaAnterior | null; documentos?: DocumentoRelatorio[] } | null> =
        tipo === 'dossie' ? carregarDossie(pet, user.id).then((r) => ({ ...r, consulta: null })) : tipo === 'preConsulta' ? carregarPreConsulta(pet, user.id) : carregarRelatorio(pet, user.id, dias).then((d) => ({ dados: d, consulta: null }))
      leitura.then(
        (r) => {
          if (!vivo) return
          setDados(r?.dados ?? null)
          setConsulta(r?.consulta ?? null)
          setDocumentos(r?.documentos ?? null)
          setSemConsulta(r == null)
        },
        (e) => vivo && setErro(mensagemDeErro(textoDeErro(e))),
      )
      return () => {
        vivo = false
      }
      // O pet é procurado a cada render; o que importa aqui é o id dele.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pet?.id, user?.id, tipo, dossieFechado, tipo === 'periodo' ? dias : 0]),
  )

  const usuarioId = user?.id
  useEffect(() => {
    if (!usuarioId) return
    let vivo = true
    carregarOcultas(usuarioId).then((lista) => vivo && setGuardadas(lista))
    return () => {
      vivo = false
    }
  }, [usuarioId])

  const mudancas = useMemo(() => (dados && consulta ? mudancasDesdeConsulta(dados) : []), [dados, consulta])

  if (!pet) return <View style={estilos.tela} />

  // A condição pedida na rota pode não existir mais: nesse caso sai o relatório completo.
  const escolhida = tipo === 'periodo' ? (dados?.condicoes.find((c) => c.condicao.id === condicaoId) ?? null) : null
  const ocultas = premium ? (guardadas ?? []) : []
  const mudancasVisiveis = mudancas.filter((g) => !ocultas.includes(g.secao))
  // Enquanto o plano e a escolha não chegam, o PDF poderia sair com uma seção que o tutor tirou.
  const pronto = guardadas != null && !plano.carregando
  const temDados = dados != null && pronto && (mudancasVisiveis.length > 0 || (documentos?.length ?? 0) > 0 || relatorioTemDados(dados, escolhida?.condicao.id, ocultas))
  const linhas = dados ? [...conteudo(dados, ocultas), ...(documentos?.length ? [`${plural(documentos.length, 'documento', 'documentos')}, com as fotos dos exames no PDF`] : [])] : []

  function alternarSecao(secao: SecaoRelatorio) {
    if (!usuarioId || !guardadas) return
    const nova = guardadas.includes(secao) ? guardadas.filter((s) => s !== secao) : [...guardadas, secao]
    setGuardadas(nova)
    salvarOcultas(usuarioId, nova)
  }

  async function gerar(modo: 'enviar' | 'imprimir') {
    if (!dados || ocupado.current) return
    ocupado.current = true
    setGerando(modo)
    try {
      const html = htmlRelatorio(dados, escolhida?.condicao.id, { ocultas, documentos, preConsulta: consulta ? { consulta, mudancas } : null })
      const resultado = await (modo === 'enviar' ? compartilharPdf(html, documentos ? 'Enviar dossiê em PDF' : 'Enviar relatório em PDF') : abrirPdf(html))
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
      <HeroiOnda icone="documento" subtitulo={pet.nome} titulo="Relatório veterinário" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <AvisoOffline />
        <Text style={estilos.intro}>Um PDF com o que você registrou, para levar à consulta ou enviar ao veterinário.</Text>

        <ControleSegmentado opcoes={['Período', 'Pré-consulta', 'Dossiê']} ativo={TIPOS.indexOf(tipo)} onSelecionar={(i) => setTipo(TIPOS[i] ?? 'periodo')} />
        {tipo === 'periodo' ? (
          <>
            <RotuloCampo texto="Período" />
            <ControleSegmentado opcoes={PERIODOS_RELATORIO.map((p) => p.rotulo)} ativo={periodo} onSelecionar={setPeriodo} />
          </>
        ) : null}

        {tipo === 'dossie' ? <Text style={estilos.intro}>Para uma consulta nova ou uma segunda opinião: os últimos 12 meses de {pet.nome}, todas as vacinas e os exames guardados, em um só PDF. Quem receber o arquivo abre os exames pelos links por 7 dias.</Text> : null}
        {dossieFechado ? (
          plano.carregando ? <ActivityIndicator color={colors.primaryDeep} /> : plano.erro ? (
            <View style={estilos.card}>
              <Text style={estilos.item}>Não deu para confirmar seu plano.</Text>
              <Pressable accessibilityRole="button" onPress={plano.recarregar} style={estilos.link}>
                <Text style={estilos.linkTexto}>Tentar de novo</Text>
              </Pressable>
            </View>
          ) : (
            <Aviso tom="roxo" titulo="O dossiê faz parte do Premium" sub="Os relatórios por período e pré-consulta continuam grátis." acao="Conhecer" onAcao={() => irParaPremium('dossie')} />
          )
        ) : null}

        {semConsulta ? (
          <View style={estilos.card}>
            <Text style={estilos.item}>Para mostrar o que mudou, registre a última consulta de {pet.nome}, mesmo que antiga. Uma consulta de hoje não conta.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/pet/[id]/consultas/nova', params: { id: pet.id } })} style={estilos.link}>
              <Text style={estilos.linkTexto}>Registrar consulta</Text>
            </Pressable>
          </View>
        ) : null}

        {dados == null && !erro && !semConsulta && !dossieFechado ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : null}
        {erro ? <Text style={estilos.erro}>{erro}</Text> : null}

        {dados && consulta ? (
          <>
            <SecaoRotulo texto="O que mudou" />
            <Text style={estilos.intro}>{textoComparacaoConsulta(consulta, dados.dias)}</Text>
            <View style={estilos.card}>
              {mudancasVisiveis.length === 0 ? <Text style={estilos.item}>Nenhuma mudança nos registros deste período.</Text> : null}
              {mudancasVisiveis.map((g) => (
                <View key={g.secao} style={estilos.grupo}>
                  <Text style={estilos.grupoTitulo}>{g.titulo}</Text>
                  {g.itens.map((i) => (
                    <Text key={i} style={estilos.item}>
                      • {i}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
            <SecaoRotulo texto="Também vai no PDF" />
          </>
        ) : null}

        {dados && tipo === 'periodo' && dados.condicoes.length > 0 ? (
          <>
            <RotuloCampo texto="O que entra" />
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
              <Text style={estilos.item}>
                {ocultas.length > 0
                  ? 'Nada para mostrar com as seções escolhidas neste período.'
                  : 'Ainda não há registros neste período. Registre no diário, em Minha Saúde ou em Remédios para montar o relatório.'}
              </Text>
            )}
          </View>
        ) : null}

        {dados && !escolhida ? (
          <>
            <SecaoRotulo texto="Seções" />
            {premium && guardadas ? (
              <>
                <Lista>
                  {SECOES_RELATORIO.map((s) => (
                    <Linha
                      key={s.chave}
                      titulo={s.rotulo}
                      direita={
                        <Interruptor
                          ligado={!guardadas.includes(s.chave) && !(s.chave === 'fotos' && guardadas.includes('condicoes'))}
                          desabilitado={s.chave === 'fotos' && guardadas.includes('condicoes')}
                          rotulo={s.rotulo}
                          onToggle={() => alternarSecao(s.chave)}
                        />
                      }
                    />
                  ))}
                </Lista>
                <Text style={estilos.nota}>Os dados do pet e as alergias vão sempre. O PDF avisa quais seções ficaram de fora.</Text>
              </>
            ) : plano.erro ? (
              <View style={estilos.card}>
                <Text style={estilos.item}>Não deu para confirmar seu plano. O relatório sai com todas as seções.</Text>
                <Pressable accessibilityRole="button" onPress={plano.recarregar} style={estilos.link}>
                  <Text style={estilos.linkTexto}>Tentar de novo</Text>
                </Pressable>
              </View>
            ) : !plano.carregando && !premium ? (
              <Lista>
                <Linha icone="coroa" tom="roxo" titulo="Escolher as seções" sub="Hoje saem todas. Escolher faz parte do Premium" onPress={() => router.push('/premium')} />
              </Lista>
            ) : null}
          </>
        ) : null}

        <Aviso tom="azul" titulo={AVISO_RELATORIO} sub="As fotos aparecem no PDF quando há internet na hora de gerar." />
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
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  intro: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  centro: { paddingVertical: 40, alignItems: 'center' },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 24 },
  pilulas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pilula: PILULA.base,
  pilulaMarcada: PILULA.ativa,
  pilulaTexto: PILULA.texto,
  pilulaTextoMarcado: PILULA.textoAtivo,
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18, gap: 6 },
  grupo: { gap: 2, marginBottom: 4 },
  grupoTitulo: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  nota: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  link: { minHeight: 44, justifyContent: 'center' },
  linkTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  item: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.text },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, gap: 4 },
  secundario: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  secundarioTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.primaryDeep },
  apagado: { color: colors.textMuted },
})
