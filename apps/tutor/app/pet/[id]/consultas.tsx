import { useCallback, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Surgir } from '../../../src/components/Animacoes'
import { alturaRodape, Aviso, Linha, Lista, RodapeFixo, SecaoRotulo } from '../../../src/components/Design'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { usePets } from '../../../src/pets/PetsProvider'
import {
  carregarConsultas,
  ehAgendada,
  type Consulta,
} from '../../../src/saude/consultas'
import { dataParaExibicao } from '../../../src/saude/types'
import { colors } from '../../../src/theme/colors'
import { fontFamily, typography } from '../../../src/theme/typography'

const MESES_CURTOS = [
  'JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN',
  'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ',
]

/**
 * Consultas do pet (redesenho, canvas "Consultas"): o cartão da próxima
 * com a data em destaque e o atalho para o relatório, o histórico em lista
 * e "Registrar consulta" fixo na base.
 */
export default function TelaConsultas() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null

  const [consultas, setConsultas] = useState<Consulta[]>([])
  const [carregando, setCarregando] = useState(true)

  // Recarrega a cada foco: volta da tela de registro já com o novo item.
  useFocusEffect(
    useCallback(() => {
      if (!id) return
      carregarConsultas(id).then(
        (lista) => {
          setConsultas(lista)
          setCarregando(false)
        },
        () => {
          setCarregando(false)
        },
      )
    }, [id]),
  )

  const agendadas = consultas
    .filter(ehAgendada)
    .sort((a, b) => a.realizada_em.localeCompare(b.realizada_em))
  const proxima = agendadas.length > 0 ? agendadas[0] : null
  const historico = consultas.filter((c) => !ehAgendada(c))

  const abrirNova = () => {
    if (!id) return
    router.push({ pathname: '/pet/[id]/consultas/nova', params: { id } })
  }

  const dataBloco = (iso: string, escuro = false) => {
    const [, m, d] = iso.split('-')
    return (
      <View style={[estilos.data, escuro && estilos.dataEscura]}>
        <Text style={[estilos.dataDia, escuro && estilos.claro]}>{d}</Text>
        <Text style={[estilos.dataMes, escuro && estilos.claro]}>{MESES_CURTOS[Number(m) - 1] ?? ''}</Text>
      </View>
    )
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="estetoscopio" subtitulo={pet?.nome ?? ''} titulo="Consultas" />

      <ScrollView
        style={estilos.flex}
        contentContainerStyle={[estilos.conteudo, { paddingBottom: alturaRodape() + 12 }]}
        showsVerticalScrollIndicator={false}
      >
        {carregando ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : (
          <>
            {proxima ? (
              <Surgir style={estilos.proxima}>
                <View style={estilos.proximaTopo}>
                  {dataBloco(proxima.realizada_em, true)}
                  <View style={estilos.flex}>
                    <Text style={estilos.proximaRotulo}>Próxima</Text>
                    <Text style={estilos.proximaTitulo} numberOfLines={2}>{proxima.motivo}</Text>
                    <Text style={estilos.proximaSub} numberOfLines={2}>
                      {[proxima.local, proxima.veterinario].filter(Boolean).join(' · ') || dataParaExibicao(proxima.realizada_em)}
                    </Text>
                  </View>
                </View>
                {id ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: '/pet/[id]/relatorio', params: { id } })}
                    style={({ pressed }) => [estilos.levar, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={estilos.levarTexto}>Levar o relatório</Text>
                  </Pressable>
                ) : null}
              </Surgir>
            ) : (
              <Aviso titulo="Nenhuma consulta agendada" sub="Marcou com a clínica? Registre aqui para receber o lembrete." tom="azul" acao="Agendar" onAcao={abrirNova} />
            )}

            <Surgir indice={1} style={estilos.secao}>
              <SecaoRotulo texto="Histórico" />
              {historico.length === 0 ? (
                <Text style={estilos.vazio}>Nenhuma consulta concluída ainda.</Text>
              ) : (
                <Lista>
                  {historico.map((c) => (
                    <Linha
                      key={c.id}
                      titulo={c.motivo}
                      sub={[c.local ?? c.veterinario ?? 'Clínica veterinária', c.realizada_em.slice(0, 4)].join(' · ')}
                      esquerda={dataBloco(c.realizada_em)}
                    />
                  ))}
                </Lista>
              )}
            </Surgir>
          </>
        )}
      </ScrollView>

      <RodapeFixo titulo="Registrar consulta" onPress={abrirNova} />
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, gap: 14 },
  secao: { gap: 8 },
  centro: { paddingVertical: 48, alignItems: 'center' },
  proxima: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 14 },
  proximaTopo: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  proximaRotulo: { fontFamily: fontFamily.extraBold, fontSize: 13, letterSpacing: 0.6, color: colors.primaryDeep },
  proximaTitulo: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 23, color: colors.black },
  proximaSub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  levar: { height: 44, borderRadius: 22, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  levarTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  data: { width: 48, height: 52, borderRadius: 14, backgroundColor: colors.healthSurface, alignItems: 'center', justifyContent: 'center' },
  dataEscura: { width: 58, height: 62, borderRadius: 16, backgroundColor: colors.black },
  dataDia: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 21, color: colors.black },
  dataMes: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.4, color: colors.healthText },
  claro: { color: colors.white },
  vazio: { ...typography.caption, color: colors.textMuted, marginLeft: 4 },
})
