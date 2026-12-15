import { useCallback, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Tocavel } from '../../../src/components/Animacoes'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { ControleSegmentado } from '../../../src/components/ControleSegmentado'
import { EstadoTela } from '../../../src/components/EstadoTela'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { Icone } from '../../../src/components/Icone'
import { mensagemDeErro } from '../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../src/lib/erros'
import { usePets } from '../../../src/pets/PetsProvider'
import {
  AVISO_DIARIO,
  carregarPeriodo,
  destaquesDoDia,
  diaIso,
  diasDoPeriodo,
  INDICADORES,
  resumoDoIndicador,
  rotuloDia,
  type Nivel,
  type RegistroDiario,
  type ResumoIndicador,
} from '../../../src/saude/diario'
import { colors } from '../../../src/theme/colors'
import { shadow } from '../../../src/theme/tokens'
import { fontFamily } from '../../../src/theme/typography'

const PERIODOS = [
  { rotulo: 'Semana', dias: 7 },
  { rotulo: 'Mês', dias: 30 },
] as const

// Verde, amarelo e vermelho com altura diferente: a leitura não depende só da cor.
const COR_NIVEL: Record<Nivel, string> = { 0: '#5DB98A', 1: '#E3B341', 2: colors.emergency }
const ALTURA_NIVEL: Record<Nivel, number> = { 0: 14, 1: 24, 2: 34 }
const LEGENDA: { nivel: Nivel; rotulo: string }[] = [
  { nivel: 0, rotulo: 'Dentro do esperado' },
  { nivel: 1, rotulo: 'Vale observar' },
  { nivel: 2, rotulo: 'Merece atenção' },
]
const LETRA_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

function letraDoDia(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number)
  return LETRA_SEMANA[new Date(a, m - 1, d).getDay()]
}

/** Uma barra por dia do período; dia sem registro fica como um traço cinza. */
function GraficoIndicador({ resumo, semanal }: { resumo: ResumoIndicador; semanal: boolean }) {
  return (
    <View style={estilos.cartao} accessible accessibilityRole="image" accessibilityLabel={`${resumo.rotulo}. ${resumo.descricao}`}>
      <View style={estilos.cartaoTopo}>
        <Text style={estilos.cartaoTitulo}>{resumo.rotulo}</Text>
        <Text style={estilos.cartaoContagem}>{resumo.registrados ? `${resumo.registrados} de ${resumo.dias.length} dias` : 'Sem registros'}</Text>
      </View>
      <View style={[estilos.barras, { gap: semanal ? 8 : 2 }]}>
        {resumo.dias.map((dia) => (
          <View key={dia.data} style={estilos.coluna}>
            <View style={estilos.colunaArea}>
              <View
                style={[
                  estilos.barra,
                  dia.opcao
                    ? { height: ALTURA_NIVEL[dia.opcao.nivel], backgroundColor: COR_NIVEL[dia.opcao.nivel] }
                    : { height: 3, backgroundColor: colors.borderStrong },
                ]}
              />
            </View>
            {semanal ? <Text style={estilos.colunaLetra}>{letraDoDia(dia.data)}</Text> : null}
          </View>
        ))}
      </View>
      {resumo.contagem.length ? (
        <Text style={estilos.cartaoResumo}>{resumo.contagem.map((c) => `${c.vezes}× ${c.opcao.rotulo.toLowerCase()}`).join(' · ')}</Text>
      ) : null}
    </View>
  )
}

/**
 * Histórico do diário de saúde: gráficos da semana e do mês por indicador e
 * a lista dos dias registrados. Para levar ao veterinário, não para
 * diagnosticar.
 */
export default function TelaDiarioHistorico() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null
  const [hoje] = useState(diaIso)
  const [periodo, setPeriodo] = useState(0)
  const [registros, setRegistros] = useState<RegistroDiario[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(() => {
    if (!id) return
    setErro(null)
    // Sempre o mês inteiro: trocar de período não consulta de novo.
    carregarPeriodo(id, diasDoPeriodo(hoje, 30)[0]).then(setRegistros, (e: unknown) => setErro(mensagemDeErro(textoDeErro(e))))
  }, [id, hoje])

  useFocusEffect(useCallback(() => carregar(), [carregar]))

  if (!pet) return <View style={estilos.tela} />

  const dias = diasDoPeriodo(hoje, PERIODOS[periodo].dias)
  const noPeriodo = (registros ?? []).filter((r) => r.data >= dias[0])
  const abrir = (data: string) => router.push({ pathname: '/pet/[id]/diario', params: { id: pet.id, data } })

  return (
    <View style={estilos.tela}>
      <HeroiOnda subtitulo={pet.nome} titulo="Histórico do diário" />
      {erro ? (
        <EstadoTela tipo="erro" texto={erro} onTentar={carregar} />
      ) : registros === null ? (
        <EstadoTela tipo="carregando" />
      ) : registros.length === 0 ? (
        <EstadoTela
          tipo="vazio"
          titulo="Nenhum dia registrado ainda"
          texto={`Registre como ${pet.sexo === 'femea' ? 'a' : 'o'} ${pet.nome} está hoje. Com alguns dias, os gráficos mostram o que mudou.`}
          acao={{ titulo: 'Registrar hoje', onPress: () => abrir(hoje) }}
        />
      ) : (
        <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
          <ControleSegmentado opcoes={PERIODOS.map((p) => p.rotulo)} ativo={periodo} onSelecionar={setPeriodo} />
          <Text style={estilos.resumoPeriodo}>
            {noPeriodo.length} de {dias.length} dias registrados
          </Text>

          <View style={estilos.legenda}>
            {LEGENDA.map((l) => (
              <View key={l.nivel} style={estilos.legendaItem}>
                <View style={[estilos.legendaMarca, { height: ALTURA_NIVEL[l.nivel] / 2, backgroundColor: COR_NIVEL[l.nivel] }]} />
                <Text style={estilos.legendaTexto}>{l.rotulo}</Text>
              </View>
            ))}
          </View>

          {INDICADORES.map((indicador) => (
            <GraficoIndicador key={indicador.chave} resumo={resumoDoIndicador(noPeriodo, indicador.chave, dias)} semanal={periodo === 0} />
          ))}

          <Text style={estilos.secao}>Dias registrados</Text>
          {noPeriodo.length === 0 ? <Text style={estilos.vazio}>Nenhum registro neste período.</Text> : null}
          <View style={estilos.lista}>
            {noPeriodo.map((r, i) => {
              const destaques = destaquesDoDia(r)
              const sintomas = r.sintomas.map((s) => s.nome).join(', ')
              const pior = destaques[0]?.nivel ?? 0
              return (
                <Tocavel
                  key={r.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${rotuloDia(r.data, hoje)}. ${destaques.map((d) => d.rotulo).join(', ') || 'Tudo dentro do esperado'}. Abrir registro`}
                  onPress={() => abrir(r.data)}
                  style={[estilos.linha, i > 0 && estilos.divisoria]}
                >
                  <View style={[estilos.marca, { backgroundColor: COR_NIVEL[pior as Nivel] }]} />
                  <View style={estilos.flex}>
                    <Text style={estilos.linhaTitulo}>{rotuloDia(r.data, hoje)}</Text>
                    <Text style={estilos.linhaSub} numberOfLines={2}>
                      {destaques.length ? destaques.map((d) => d.rotulo).join(' · ') : 'Tudo dentro do esperado'}
                    </Text>
                    {sintomas ? (
                      <Text style={estilos.linhaSub} numberOfLines={1}>
                        Sintomas: {sintomas}
                      </Text>
                    ) : null}
                    {r.anotacao ? (
                      <Text style={estilos.linhaNota} numberOfLines={2}>
                        {r.anotacao}
                      </Text>
                    ) : null}
                  </View>
                  <Icone nome="seta" size={18} cor={colors.textMuted} />
                </Tocavel>
              )
            })}
          </View>

          <Text style={estilos.aviso}>{AVISO_DIARIO}</Text>
          <BotaoPrimario titulo="Registrar hoje" onPress={() => abrir(hoje)} />
        </ScrollView>
      )}
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 32, gap: 10 },
  resumoPeriodo: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.textMuted, marginTop: 4 },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6, marginBottom: 2 },
  legendaItem: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  legendaMarca: { width: 8, borderRadius: 3 },
  legendaTexto: { fontFamily: fontFamily.medium, fontSize: 12, color: colors.textMuted },
  cartao: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 10, ...shadow.card },
  cartaoTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  cartaoTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  cartaoContagem: { fontFamily: fontFamily.medium, fontSize: 12, color: colors.textMuted },
  barras: { flexDirection: 'row', alignItems: 'flex-end' },
  coluna: { flex: 1, alignItems: 'center', gap: 4 },
  colunaArea: { height: 36, alignSelf: 'stretch', justifyContent: 'flex-end' },
  barra: { alignSelf: 'stretch', borderRadius: 4 },
  colunaLetra: { fontFamily: fontFamily.medium, fontSize: 11, color: colors.textMuted },
  cartaoResumo: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 18, color: colors.text },
  secao: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black, marginTop: 10 },
  vazio: { fontFamily: fontFamily.regular, fontSize: 14, color: colors.textMuted },
  lista: { backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden', ...shadow.card },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  marca: { width: 8, alignSelf: 'stretch', borderRadius: 4 },
  linhaTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  linhaSub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 1 },
  linhaNota: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 18, color: colors.text, marginTop: 4 },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 17, color: colors.textMuted, textAlign: 'center', marginVertical: 8, paddingHorizontal: 12 },
})
