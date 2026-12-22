import { Linha, Lista, SecaoRotulo, TextoFim } from '../../src/components/Design'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { AvisoOffline } from '../../src/components/AvisoOffline'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { useAuth } from '../../src/auth/AuthProvider'
import { apagarFeito, carregarFeitos } from '../../src/cuidados/dados'
import { agruparPorDia, diaLocal, horaLocal, porPessoa, rotuloDia, type CuidadoFeito } from '../../src/cuidados/regras'
import { carregarCuidadores, nomeAutor, type Cuidadores } from '../../src/guarda/guarda'
import { mensagemDeErro } from '../../src/lib/cacheOffline'
import { textoDeErro } from '../../src/lib/erros'
import { usePets } from '../../src/pets/PetsProvider'
import { useLimitesPlano } from '../../src/premium/useLimitesPlano'
import { colors } from '../../src/theme/colors'
import { fontFamily } from '../../src/theme/typography'

const DIAS = 30

/** Histórico de cuidados concluídos nos últimos 30 dias, com quem fez. */
export default function HistoricoDeCuidados() {
  const { petId } = useLocalSearchParams<{ petId: string }>()
  const { session } = useAuth()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === petId) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(petId) === true

  const [feitos, setFeitos] = useState<CuidadoFeito[] | null>(null)
  const [cuidadores, setCuidadores] = useState<Cuidadores | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    if (!petId) return
    const desde = new Date()
    desde.setHours(0, 0, 0, 0)
    desde.setDate(desde.getDate() - DIAS)
    try {
      setFeitos(await carregarFeitos(petId, desde))
      setErro(null)
    } catch (e) {
      setErro(mensagemDeErro(textoDeErro(e)))
    }
  }, [petId])

  useFocusEffect(
    useCallback(() => {
      carregar()
      if (petId) carregarCuidadores(petId).then(setCuidadores, () => undefined)
    }, [carregar, petId]),
  )

  const compartilhado = (cuidadores?.pessoas.length ?? 0) > 0
  const nome = (id: string | null) => (id ? nomeAutor(id, session?.user.id, cuidadores) : 'Alguém')
  const hoje = diaLocal(new Date())

  function apagar(f: CuidadoFeito) {
    if (somenteLeitura) return
    Alert.alert(`Tirar "${f.titulo}" do histórico?`, 'Use quando foi marcado por engano. O lembrete continua na próxima data.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Tirar',
        style: 'destructive',
        onPress: () => {
          apagarFeito(f.id).then(carregar, (e) => Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e))))
        },
      },
    ])
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="relogio" subtitulo={pet?.nome ?? 'Cuidados'} titulo="Histórico de cuidados" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <AvisoOffline />
        {feitos == null && !erro ? <ActivityIndicator color={colors.primaryDeep} style={estilos.centro} /> : null}
        {erro && feitos == null ? <Text style={estilos.erro}>{erro}</Text> : null}
        {feitos?.length === 0 ? <Text style={estilos.vazio}>Nenhum cuidado concluído nos últimos {DIAS} dias. Eles aparecem aqui quando você toca em Feito.</Text> : null}

        {feitos && feitos.length > 0 && compartilhado ? (
          <View style={estilos.bloco}>
            <SecaoRotulo texto={`Quem fez nos últimos ${DIAS} dias`} />
            <Lista>
              {porPessoa(feitos).map((p) => <Linha key={p.autor ?? 'sem'} icone="pessoa" titulo={nome(p.autor)} direita={<TextoFim texto={`${p.vezes} ${p.vezes === 1 ? 'cuidado' : 'cuidados'}`} />} />)}
            </Lista>
          </View>
        ) : null}

        {agruparPorDia(feitos ?? []).map((grupo) => (
          <View key={grupo.dia} style={estilos.bloco}>
            <SecaoRotulo texto={rotuloDia(grupo.dia, hoje)} />
            <Lista>
              {grupo.itens.map((f) => (
                <Pressable key={f.id} accessibilityRole="button" accessibilityHint={somenteLeitura ? undefined : 'Segure para tirar do histórico'} onLongPress={() => apagar(f)}>
                  <Linha marcado semRisco titulo={f.titulo} sub={`${horaLocal(f.feito_em)}${compartilhado ? ` · ${nome(f.feito_por)}` : ''}`} />
                </Pressable>
              ))}
            </Lista>
          </View>
        ))}

        {feitos && feitos.length > 0 ? (
          <Text style={estilos.nota}>Aqui ficam os lembretes e itens da rotina marcados como feitos. Doses de remédio e refeições têm o próprio registro, em Medicamentos e Alimentação.</Text>
        ) : null}
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 32, gap: 12 },
  centro: { paddingVertical: 48 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 40 },
  vazio: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted, textAlign: 'center', paddingVertical: 40 },
  bloco: { gap: 12 },
  nota: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
})
