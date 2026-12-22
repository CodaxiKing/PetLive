import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../../../src/auth/AuthProvider'
import { Tocavel } from '../../../../../src/components/Animacoes'
import { AvisoOffline } from '../../../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../../../src/components/BotaoPrimario'
import { ControleSegmentado } from '../../../../../src/components/ControleSegmentado'
import { HeroiOnda } from '../../../../../src/components/HeroiOnda'
import { Icone } from '../../../../../src/components/Icone'
import { mensagemDeErro } from '../../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../../src/lib/erros'
import { repositorioPasseiosLocal } from '../../../../../src/passeios/local'
import { usePets } from '../../../../../src/pets/PetsProvider'
import { dataParaExibicao } from '../../../../../src/pets/types'
import { motivoSomenteLeitura } from '../../../../../src/premium/limites'
import { useLimitesPlano } from '../../../../../src/premium/useLimitesPlano'
import {
  apagarCondicao,
  carregarCatalogo,
  carregarCondicao,
  carregarRegistros,
  carregarTratamentos,
  definirAtiva,
  ligarTratamento,
  urlsFotosCondicao,
  type Tratamento,
} from '../../../../../src/saude/condicoes'
import { AVISO_CONDICAO, CATALOGO_EMBUTIDO, type Condicao } from '../../../../../src/saude/condicoesCatalogo'
import {
  camposDeGrafico,
  linhasDoRegistro,
  registroPedeAtencao,
  resumoCondicao,
  serieCampo,
  serieEpisodios,
  tempoDesde,
  type CondicaoPet,
  type RegistroCondicao,
} from '../../../../../src/saude/condicoesRegras'
import { isoLocal } from '../../../../../src/saude/diarioRegras'
import { GraficoDiario, LegendaDiario } from '../../../../../src/saude/GraficoDiario'
import { minutosPorDia, registrosParaGrafico, resumoPasseios, resumoPeso, serieDePeso } from '../../../../../src/saude/obesidade'
import { CompararFotos, LembretesCondicao, PesoEPasseios } from '../../../../../src/saude/PainelExtras'
import { carregarPesos, type RegistroPeso } from '../../../../../src/saude/peso'
import { colors } from '../../../../../src/theme/colors'
import { fontFamily } from '../../../../../src/theme/typography'

const PERIODOS = [
  { rotulo: 'Semana', dias: 7 },
  { rotulo: 'Mês', dias: 30 },
] as const
const HISTORICO = 30

const p2 = (n: number) => String(n).padStart(2, '0')
/** Instante ISO -> '15/12 · 08:30' no fuso do aparelho. */
function quando(iso: string): string {
  const d = new Date(iso)
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)} · ${p2(d.getHours())}:${p2(d.getMinutes())}`
}

/**
 * Painel de uma condição: resumo do período, gráficos dos campos numéricos,
 * tratamentos ligados e o histórico de registros. Mostra o que foi anotado,
 * sem interpretar.
 */
export default function PainelCondicao() {
  const { id, condicao: condicaoId } = useLocalSearchParams<{ id: string; condicao: string }>()
  const { user } = useAuth()
  const usuarioId = user?.id
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [catalogo, setCatalogo] = useState<Condicao[]>(CATALOGO_EMBUTIDO)
  const [condicao, setCondicao] = useState<CondicaoPet | null>(null)
  const [registros, setRegistros] = useState<RegistroCondicao[] | null>(null)
  const [tratamentos, setTratamentos] = useState<Tratamento[]>([])
  const [fotos, setFotos] = useState<Record<string, string>>({})
  const [pesos, setPesos] = useState<RegistroPeso[]>([])
  /** Null = os passeios deste aparelho ainda não foram lidos. */
  const [minutos, setMinutos] = useState<Map<string, number> | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [periodo, setPeriodo] = useState(1)
  const [ligando, setLigando] = useState(false)
  const [ocupado, setOcupado] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    if (!id || !condicaoId) return
    try {
      const [c, regs] = await Promise.all([carregarCondicao(condicaoId), carregarRegistros(condicaoId)])
      if (!c || c.pet_id !== id) {
        setErro('Esta condição não está mais disponível.')
        return
      }
      setCondicao(c)
      setRegistros(regs)
      setErro(null)
      // As fotos do histórico e a mais antiga de todas, para comparar com a mais recente.
      const caminhos = regs.flatMap((r, i) => (r.foto_path && (i < HISTORICO || !regs.slice(i + 1).some((x) => x.foto_path)) ? [r.foto_path] : []))
      urlsFotosCondicao(caminhos).then(setFotos, () => undefined)
      // Sem a lista de tratamentos o painel segue valendo.
      carregarTratamentos(id).then(setTratamentos, () => undefined)
      if (c.tipo === 'obesidade') {
        carregarPesos(id).then(setPesos, () => undefined)
        if (usuarioId) repositorioPasseiosLocal(usuarioId).carregar().then((lista) => setMinutos(minutosPorDia(lista, id)), () => setMinutos(null))
      }
    } catch (e) {
      setErro(mensagemDeErro(textoDeErro(e)))
    }
  }, [id, condicaoId, usuarioId])

  useFocusEffect(
    useCallback(() => {
      carregarCatalogo().then(setCatalogo)
      carregar()
    }, [carregar]),
  )

  const obesidade = condicao?.tipo === 'obesidade'
  const paraGrafico = useMemo(
    () => (obesidade ? registrosParaGrafico(registros ?? [], pesos, minutos ?? new Map()) : (registros ?? [])),
    [obesidade, registros, pesos, minutos],
  )

  if (!pet) return <View style={estilos.tela} />

  const definicao = condicao ? catalogo.find((c) => c.tipo === condicao.tipo) : undefined
  if (!condicao || !definicao || registros == null) {
    return (
      <View style={estilos.tela}>
        <HeroiOnda icone="coracao" subtitulo={pet.nome} titulo="Minha Saúde" />
        <View style={estilos.centro}>{erro ? <Text style={estilos.erro}>{erro}</Text> : <ActivityIndicator color={colors.primaryDeep} />}</View>
      </View>
    )
  }

  const hoje = isoLocal(new Date())
  const dias = PERIODOS[periodo]?.dias ?? 30
  const resumo = resumoCondicao(registros, definicao, hoje, dias)
  const graficos = camposDeGrafico(definicao)
  const ligados = tratamentos.filter((t) => t.condicao_id === condicao.id)
  const podeEditar = !somenteLeitura
  const desde = tempoDesde(condicao.diagnosticada_em, hoje)

  const abrirRegistro = (registroId?: string) =>
    router.push({ pathname: '/pet/[id]/saude/[condicao]/registro', params: { id: pet.id, condicao: condicao.id, ...(registroId ? { registro: registroId } : {}) } })

  async function alternarTratamento(t: Tratamento) {
    if (!condicao) return
    setOcupado(t.id)
    try {
      await ligarTratamento(t.id, t.condicao_id === condicao.id ? null : condicao.id)
      setTratamentos(await carregarTratamentos(pet!.id))
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setOcupado(null)
    }
  }

  async function mudarAtiva(ativa: boolean) {
    try {
      await definirAtiva(condicao!.id, ativa)
      await carregar()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    }
  }

  function confirmarEncerrar() {
    Alert.alert(`Encerrar o acompanhamento de ${definicao!.nome}?`, 'Os registros continuam guardados e você pode reabrir depois. Os lembretes continuam avisando até você apagar. Encerrar aqui não muda nenhum tratamento: isso é com o veterinário.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Encerrar', onPress: () => mudarAtiva(false) },
    ])
  }

  function confirmarApagar() {
    Alert.alert(`Apagar ${definicao!.nome}?`, `A condição e ${registros!.length === 1 ? 'o registro dela' : `os ${registros!.length} registros dela`}, com as fotos, serão apagados. Não dá para desfazer.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          try {
            await apagarCondicao(condicao!.id)
            router.back()
          } catch (e) {
            Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e)))
          }
        },
      },
    ])
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="coracao" subtitulo={pet.nome} titulo={definicao.nome} />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <AvisoOffline />

        <View style={estilos.resumo}>
          {condicao.ativa ? null : (
            <Text style={estilos.encerrada}>Acompanhamento encerrado{condicao.encerrada_em ? ` em ${dataParaExibicao(condicao.encerrada_em)}` : ''}</Text>
          )}
          <Text style={estilos.resumoTexto}>{resumo.texto}</Text>
          {condicao.diagnosticada_em ? (
            <Text style={estilos.sub}>
              Diagnóstico em {dataParaExibicao(condicao.diagnosticada_em)}
              {desde && desde !== 'Hoje' ? ` (${desde.toLocaleLowerCase('pt-BR')})` : ''}
            </Text>
          ) : null}
          {condicao.veterinario ? <Text style={estilos.sub}>Acompanha: {condicao.veterinario}</Text> : null}
          {condicao.observacao ? <Text style={estilos.sub}>{condicao.observacao}</Text> : null}
        </View>

        {obesidade ? (
          <PesoEPasseios petId={pet.id} peso={resumoPeso(serieDePeso(registros, pesos), hoje)} passeios={minutos ? resumoPasseios(minutos, hoje, dias) : null} />
        ) : null}

        {paraGrafico.length > 0 && (graficos.length > 0 || definicao.episodio) ? (
          <>
            <ControleSegmentado opcoes={PERIODOS.map((p) => p.rotulo)} ativo={periodo} onSelecionar={setPeriodo} />
            {graficos.some((g) => g.tipo === 'escala') ? <LegendaDiario /> : null}
            {definicao.episodio ? (
              <GraficoDiario rotulo={`${definicao.registro.plural.charAt(0).toLocaleUpperCase('pt-BR')}${definicao.registro.plural.slice(1)} por dia`} serie={serieEpisodios(registros, definicao, hoje, dias)} />
            ) : null}
            {graficos.map((g) => (
              <GraficoDiario key={g.chave} rotulo={g.tipo === 'numero' ? `${g.rotulo} (${g.unidade})` : g.rotulo} serie={serieCampo(paraGrafico, g, hoje, dias)} />
            ))}
          </>
        ) : null}

        <View style={estilos.bloco}>
          <View style={estilos.blocoTopo}>
            <Text style={estilos.secao}>Tratamentos ligados</Text>
            {podeEditar && tratamentos.length > 0 ? (
              <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setLigando(true)}>
                <Text style={estilos.acao}>{ligados.length > 0 ? 'Alterar' : 'Ligar'}</Text>
              </Pressable>
            ) : null}
          </View>
          {ligados.length === 0 ? (
            <Text style={estilos.sub}>
              {tratamentos.length === 0
                ? 'Cadastre em Remédios ou Suplementos o que o veterinário prescreveu para ligar aqui.'
                : 'Nenhum remédio ou suplemento ligado a esta condição.'}
            </Text>
          ) : (
            ligados.map((t) => (
              <Tocavel
                key={t.id}
                accessibilityRole="button"
                accessibilityLabel={`${t.nome}, ${t.tipo === 'suplemento' ? 'suplemento' : 'remédio'}`}
                onPress={() => router.push({ pathname: t.tipo === 'suplemento' ? '/pet/[id]/suplementos' : '/pet/[id]/medicamentos', params: { id: pet.id } })}
                style={estilos.tratamento}
              >
                <Icone nome={t.tipo === 'suplemento' ? 'frasco' : 'capsula'} size={18} cor={colors.premiumText} />
                <View style={estilos.flex}>
                  <Text style={estilos.tratamentoNome} numberOfLines={1}>{t.nome}</Text>
                  <Text style={estilos.sub} numberOfLines={1}>{t.tipo === 'suplemento' ? 'Suplemento' : 'Remédio'} · {t.dose}</Text>
                </View>
                <Icone nome="seta" size={16} cor={colors.textMuted} />
              </Tocavel>
            ))
          )}
          {podeEditar && condicao.ativa ? (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push({ pathname: '/pet/[id]/remedio/novo', params: { id: pet.id } })}>
              <Text style={estilos.acao}>Cadastrar remédio prescrito</Text>
            </Pressable>
          ) : null}
        </View>

        <LembretesCondicao petId={pet.id} condicaoId={condicao.id} definicao={definicao} podeEditar={podeEditar} podeCriar={podeEditar && condicao.ativa} />
        <CompararFotos registros={registros} urls={fotos} definicao={definicao} />

        <View style={estilos.bloco}>
          <Text style={estilos.secao}>Histórico</Text>
          {registros.length === 0 ? (
            <Text style={estilos.sub}>Nenhum {definicao.registro.singular} ainda. O primeiro já começa a formar o histórico para a consulta.</Text>
          ) : null}
          {registros.slice(0, HISTORICO).map((r, i) => {
            const linhas = linhasDoRegistro(definicao, r.dados)
            const atencao = registroPedeAtencao(definicao, r.dados)
            const foto = r.foto_path ? fotos[r.foto_path] : undefined
            return (
              <Tocavel
                key={r.id}
                accessibilityRole="button"
                accessibilityLabel={`${quando(r.registrado_em)}. ${linhas.join('. ')}${atencao ? '. Marcado como fora do habitual' : ''}`}
                onPress={() => abrirRegistro(r.id)}
                style={[estilos.registro, i > 0 && estilos.divisoria]}
              >
                <View style={estilos.flex}>
                  <Text style={estilos.registroQuando}>
                    {quando(r.registrado_em)}
                    {atencao ? <Text style={estilos.atencao}>  · fora do habitual</Text> : null}
                  </Text>
                  {linhas.length > 0 ? <Text style={estilos.registroTexto} numberOfLines={4}>{linhas.join(' · ')}</Text> : null}
                  {r.observacao ? <Text style={estilos.sub} numberOfLines={3}>{r.observacao}</Text> : null}
                </View>
                {foto ? <Image source={{ uri: foto }} style={estilos.miniatura} accessibilityLabel="Foto do registro" /> : r.foto_path ? <Icone nome="camera" size={18} cor={colors.textMuted} /> : null}
              </Tocavel>
            )
          })}
          {registros.length > HISTORICO ? <Text style={estilos.sub}>Mostrando os {HISTORICO} mais recentes de {registros.length}.</Text> : null}
        </View>

        <Text style={estilos.aviso}>{AVISO_CONDICAO}</Text>

        {registros.length > 0 ? (
          <Tocavel
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/pet/[id]/relatorio', params: { id: pet.id, condicao: condicao.id } })}
            style={estilos.relatorio}
          >
            <Text style={estilos.relatorioTexto}>Gerar relatório desta condição em PDF</Text>
            <Icone nome="seta" size={16} cor={colors.black} />
          </Tocavel>
        ) : null}

        {podeEditar ? (
          <View style={estilos.acoes}>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={condicao.ativa ? confirmarEncerrar : () => mudarAtiva(true)}>
              <Text style={estilos.acao}>{condicao.ativa ? 'Encerrar acompanhamento' : 'Reabrir acompanhamento'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={confirmarApagar}>
              <Text style={[estilos.acao, estilos.perigo]}>Apagar</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      {condicao.ativa ? (
        <View style={estilos.rodape}>
          {somenteLeitura ? <Text style={estilos.leitura}>{motivoSomenteLeitura(limites?.dados, id)}</Text> : null}
          <BotaoPrimario titulo={`Registrar ${definicao.registro.singular}`} desabilitado={somenteLeitura} onPress={() => abrirRegistro()} />
        </View>
      ) : null}

      <Modal visible={ligando} transparent animationType="fade" onRequestClose={() => setLigando(false)}>
        <View style={estilos.fundoModal}>
          <View style={estilos.folha}>
            <Text style={estilos.folhaTitulo}>Tratamentos de {definicao.nome}</Text>
            <Text style={estilos.sub}>Marque o que o veterinário prescreveu para esta condição.</Text>
            <ScrollView style={estilos.folhaLista}>
              {tratamentos.map((t) => {
                const marcado = t.condicao_id === condicao.id
                return (
                  <Pressable
                    key={t.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: marcado, busy: ocupado === t.id }}
                    disabled={ocupado != null}
                    onPress={() => alternarTratamento(t)}
                    style={estilos.opcao}
                  >
                    <View style={[estilos.marca, marcado && estilos.marcaAtiva]}>
                      {ocupado === t.id ? <ActivityIndicator size="small" color={marcado ? colors.white : colors.black} /> : marcado ? <Icone nome="check" size={14} cor={colors.white} espessura={2.6} /> : null}
                    </View>
                    <View style={estilos.flex}>
                      <Text style={estilos.tratamentoNome} numberOfLines={1}>{t.nome}</Text>
                      <Text style={estilos.sub} numberOfLines={1}>
                        {t.tipo === 'suplemento' ? 'Suplemento' : 'Remédio'}
                        {t.condicao_id && !marcado ? ' · ligado a outra condição' : ''}
                      </Text>
                    </View>
                  </Pressable>
                )
              })}
            </ScrollView>
            <BotaoPrimario titulo="Pronto" onPress={() => setLigando(false)} />
          </View>
        </View>
      </Modal>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center' },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  resumo: { backgroundColor: colors.healthSurface, borderRadius: 24, padding: 16, gap: 4 },
  resumoTexto: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  encerrada: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.healthText },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  bloco: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18, gap: 8 },
  blocoTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  secao: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2, color: colors.black, marginTop: 8 },
  acao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  perigo: { color: colors.danger },
  tratamento: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  tratamentoNome: { fontFamily: fontFamily.semiBold, fontSize: 15, color: colors.black },
  registro: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  registroQuando: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.black },
  atencao: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.warningText },
  registroTexto: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.text },
  miniatura: { width: 52, height: 52, borderRadius: 12, backgroundColor: colors.disabled },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
  relatorio: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 54, paddingHorizontal: 18, borderRadius: 27, backgroundColor: colors.primarySurface },
  relatorioTexto: { flexShrink: 1, fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  acoes: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 4 },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, gap: 8 },
  leitura: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.warningText, textAlign: 'center' },
  fundoModal: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  folha: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 36, gap: 10, maxHeight: '80%' },
  folhaTitulo: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
  folhaLista: { flexGrow: 0 },
  opcao: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  marca: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  marcaAtiva: { backgroundColor: colors.black, borderColor: colors.black },
})
