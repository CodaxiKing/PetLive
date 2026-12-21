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
      <HeroiOnda subtitulo={pet?.nome ?? 'Cuidados'} titulo="Histórico de cuidados" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <AvisoOffline />
        {feitos == null && !erro ? <ActivityIndicator color={colors.primaryDeep} style={estilos.centro} /> : null}
        {erro && feitos == null ? <Text style={estilos.erro}>{erro}</Text> : null}
        {feitos?.length === 0 ? <Text style={estilos.vazio}>Nenhum cuidado concluído nos últimos {DIAS} dias. Eles aparecem aqui quando você toca em Feito.</Text> : null}

        {feitos && feitos.length > 0 && compartilhado ? (
          <View style={estilos.bloco}>
            <Text style={estilos.secao}>Quem fez nos últimos {DIAS} dias</Text>
            {porPessoa(feitos).map((p) => (
              <Text key={p.autor ?? 'sem'} style={estilos.sub}>
                {nome(p.autor)}: {p.vezes} {p.vezes === 1 ? 'cuidado' : 'cuidados'}
              </Text>
            ))}
          </View>
        ) : null}

        {agruparPorDia(feitos ?? []).map((grupo) => (
          <View key={grupo.dia} style={estilos.bloco}>
            <Text style={estilos.secao}>{rotuloDia(grupo.dia, hoje)}</Text>
            {grupo.itens.map((f, i) => (
              <Pressable key={f.id} accessibilityRole="button" accessibilityHint={somenteLeitura ? undefined : 'Segure para tirar do histórico'} onLongPress={() => apagar(f)} style={[estilos.item, i > 0 && estilos.divisoria]}>
                <Text style={estilos.itemTitulo} numberOfLines={2}>{f.titulo}</Text>
                <Text style={estilos.sub}>
                  {horaLocal(f.feito_em)}
                  {compartilhado ? ` · ${nome(f.feito_por)}` : ''}
                </Text>
              </Pressable>
            ))}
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
  bloco: { backgroundColor: colors.surface, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 18, gap: 4 },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  item: { paddingVertical: 10, minHeight: 48, justifyContent: 'center' },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  itemTitulo: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 20, color: colors.black },
  nota: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted },
})
