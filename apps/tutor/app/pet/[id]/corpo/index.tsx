import { useCallback, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Tocavel } from '../../../../src/components/Animacoes'
import { AvisoOffline } from '../../../../src/components/AvisoOffline'
import { ControleSegmentado } from '../../../../src/components/ControleSegmentado'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { Icone } from '../../../../src/components/Icone'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { dataParaExibicao } from '../../../../src/pets/types'
import { motivoSomenteLeitura } from '../../../../src/premium/limites'
import { useLimitesPlano } from '../../../../src/premium/useLimitesPlano'
import { carregarMarcacoes, carregarRegistrosDoPet } from '../../../../src/saude/corpo'
import {
  AVISO_MAPA,
  especieDoMapa,
  evolucao,
  formatarTamanho,
  haQuantoTempo,
  rotuloRegiao,
  rotuloTipo,
  type Lado,
  type Marcacao,
  type RegistroMarcacao,
} from '../../../../src/saude/corpoRegras'
import { isoLocal } from '../../../../src/saude/diarioRegras'
import { SilhuetaPet } from '../../../../src/saude/SilhuetaPet'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

const LADOS: Lado[] = ['esquerdo', 'direito']

/**
 * Mapa corporal: a silhueta do pet (cão ou gato) dos dois lados, com as
 * marcações numeradas. Tocar no corpo abre uma marcação nova naquele ponto;
 * tocar em um item da lista abre o histórico dela.
 */
export default function TelaMapaCorporal() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [marcacoes, setMarcacoes] = useState<Marcacao[] | null>(null)
  const [registros, setRegistros] = useState<RegistroMarcacao[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [lado, setLado] = useState(0)

  useFocusEffect(
    useCallback(() => {
      if (!id) return
      let vivo = true
      Promise.all([carregarMarcacoes(id), carregarRegistrosDoPet(id)]).then(
        ([m, r]) => {
          if (!vivo) return
          setMarcacoes(m)
          setRegistros(r)
          setErro(null)
        },
        (e) => vivo && setErro(mensagemDeErro(textoDeErro(e))),
      )
      return () => {
        vivo = false
      }
    }, [id]),
  )

  if (!pet) return <View style={estilos.tela} />

  const hoje = isoLocal(new Date())
  const ladoAtual = LADOS[lado] ?? 'esquerdo'
  // O número é o mesmo no desenho e na lista, contando das mais antigas para as mais novas.
  const numeradas = [...(marcacoes ?? [])].reverse().map((m, i) => ({ ...m, numero: i + 1 }))
  const abertas = numeradas.filter((m) => !m.resolvida_em).reverse()
  const resolvidas = numeradas.filter((m) => m.resolvida_em).reverse()
  const noLado = numeradas.filter((m) => m.lado === ladoAtual)
  const outroLado = abertas.filter((m) => m.lado !== ladoAtual).length

  const abrir = (m: Marcacao) => router.push({ pathname: '/pet/[id]/corpo/[marcacao]', params: { id: pet.id, marcacao: m.id } })

  function item(m: Marcacao & { numero: number }, i: number) {
    const e = evolucao(m, registros.filter((r) => r.marcacao_id === m.id), hoje)
    const detalhes = [
      m.resolvida_em ? `Resolvida em ${dataParaExibicao(m.resolvida_em)}` : `Notada ${haQuantoTempo(e.dias)}`,
      e.ultimoTamanho != null ? formatarTamanho(e.ultimoTamanho) : null,
      e.fotos ? `${e.fotos} ${e.fotos === 1 ? 'foto' : 'fotos'}` : null,
    ].filter(Boolean)
    return (
      <Tocavel key={m.id} accessibilityRole="button" accessibilityLabel={`Marcação ${m.numero}: ${rotuloTipo(m.tipo)}, ${rotuloRegiao(m.regiao, m.lado)}. ${detalhes.join(', ')}`} onPress={() => abrir(m)} style={[estilos.item, i > 0 && estilos.divisoria]}>
        <View style={[estilos.numero, m.resolvida_em ? estilos.numeroApagado : null]}>
          <Text style={estilos.numeroTexto}>{m.numero}</Text>
        </View>
        <View style={estilos.flex}>
          <Text style={estilos.itemTitulo} numberOfLines={1}>{rotuloTipo(m.tipo)}</Text>
          <Text style={estilos.sub} numberOfLines={1}>{rotuloRegiao(m.regiao, m.lado)}</Text>
          <Text style={estilos.sub} numberOfLines={1}>{detalhes.join(' · ')}</Text>
        </View>
        <Icone nome="seta" size={16} cor={colors.textMuted} />
      </Tocavel>
    )
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda subtitulo={pet.nome} titulo="Mapa corporal" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <AvisoOffline />

        <ControleSegmentado opcoes={['Lado esquerdo', 'Lado direito']} ativo={lado} onSelecionar={setLado} />
        <SilhuetaPet
          especie={especieDoMapa(pet.especie)}
          lado={ladoAtual}
          pontos={noLado.map((m) => ({ id: m.id, x: m.x, y: m.y, numero: m.numero, apagado: Boolean(m.resolvida_em) }))}
          descricao={`${pet.nome}, lado ${ladoAtual}. ${noLado.length === 0 ? 'Sem marcações' : `${noLado.length} ${noLado.length === 1 ? 'marcação' : 'marcações'}`}`}
          onTocar={
            somenteLeitura || marcacoes == null
              ? undefined
              : (ponto) => router.push({ pathname: '/pet/[id]/corpo/nova', params: { id: pet.id, lado: ladoAtual, x: String(ponto.x), y: String(ponto.y) } })
          }
        />
        <Text style={estilos.dica}>
          {somenteLeitura ? motivoSomenteLeitura(limites?.dados, id) : 'Toque no lugar do corpo onde você notou a ferida, coceira, nódulo ou lesão.'}
          {outroLado > 0 ? ` Há ${outroLado} ${outroLado === 1 ? 'marcação aberta' : 'marcações abertas'} no outro lado.` : ''}
        </Text>

        {marcacoes == null && !erro ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : null}
        {erro && marcacoes == null ? <Text style={estilos.erro}>{erro}</Text> : null}

        {abertas.length > 0 ? (
          <>
            <Text style={estilos.secao}>Em acompanhamento</Text>
            <View style={estilos.lista}>{abertas.map(item)}</View>
          </>
        ) : null}
        {resolvidas.length > 0 ? (
          <>
            <Text style={estilos.secao}>Resolvidas</Text>
            <View style={estilos.lista}>{resolvidas.map(item)}</View>
          </>
        ) : null}

        <Text style={estilos.aviso}>{AVISO_MAPA}</Text>
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 32, gap: 12 },
  dica: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 19, color: colors.textMuted },
  centro: { paddingVertical: 32, alignItems: 'center' },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 24 },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  lista: { backgroundColor: colors.surface, borderRadius: 22, paddingHorizontal: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  numero: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.emergency, alignItems: 'center', justifyContent: 'center' },
  numeroApagado: { backgroundColor: colors.textMuted },
  numeroTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.white },
  itemTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
})
