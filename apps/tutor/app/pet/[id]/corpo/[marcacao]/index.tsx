import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Tocavel } from '../../../../../src/components/Animacoes'
import { AvisoOffline } from '../../../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../../../../src/components/HeroiOnda'
import { Icone } from '../../../../../src/components/Icone'
import { mensagemDeErro } from '../../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../../src/lib/erros'
import { usePets } from '../../../../../src/pets/PetsProvider'
import { dataParaExibicao } from '../../../../../src/pets/types'
import { motivoSomenteLeitura } from '../../../../../src/premium/limites'
import { useLimitesPlano } from '../../../../../src/premium/useLimitesPlano'
import { apagarMarcacao, apagarRegistro, carregarMarcacao, definirResolvida, urlsFotosCorpo } from '../../../../../src/saude/corpo'
import {
  AVISO_MAPA,
  especieDoMapa,
  evolucao,
  formatarTamanho,
  fotosDaMarcacao,
  haQuantoTempo,
  rotuloRegiao,
  rotuloTipo,
  type Marcacao,
  type RegistroMarcacao,
} from '../../../../../src/saude/corpoRegras'
import { isoLocal } from '../../../../../src/saude/diarioRegras'
import { SilhuetaPet } from '../../../../../src/saude/SilhuetaPet'
import { colors } from '../../../../../src/theme/colors'
import { fontFamily } from '../../../../../src/theme/typography'

/**
 * Histórico de uma marcação: onde fica, há quanto tempo foi notada, a
 * primeira e a última medida e cada acompanhamento com a foto. Mostra os
 * números como foram registrados, sem dizer se melhorou ou piorou.
 */
export default function TelaMarcacao() {
  const { id, marcacao: marcacaoId } = useLocalSearchParams<{ id: string; marcacao: string }>()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [marcacao, setMarcacao] = useState<Marcacao | null>(null)
  const [registros, setRegistros] = useState<RegistroMarcacao[]>([])
  const [fotos, setFotos] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    if (!id || !marcacaoId) return
    try {
      const dados = await carregarMarcacao(marcacaoId)
      if (!dados || dados.marcacao.pet_id !== id) return setErro('Esta marcação não está mais disponível.')
      setMarcacao(dados.marcacao)
      setRegistros(dados.registros)
      setErro(null)
      urlsFotosCorpo(dados.registros.flatMap((r) => (r.foto_path ? [r.foto_path] : []))).then(setFotos, () => undefined)
    } catch (e) {
      setErro(mensagemDeErro(textoDeErro(e)))
    }
  }, [id, marcacaoId])

  useFocusEffect(
    useCallback(() => {
      carregar()
    }, [carregar]),
  )

  if (!pet) return <View style={estilos.tela} />
  if (!marcacao) {
    return (
      <View style={estilos.tela}>
        <HeroiOnda icone="cachorro" subtitulo={pet.nome} titulo="Mapa corporal" />
        <View style={estilos.centro}>{erro ? <Text style={estilos.erro}>{erro}</Text> : <ActivityIndicator color={colors.primaryDeep} />}</View>
      </View>
    )
  }

  const hoje = isoLocal(new Date())
  const e = evolucao(marcacao, registros, hoje)
  const comFoto = fotosDaMarcacao(registros)
  const doMaisNovo = [...registros].reverse()

  async function resolver(resolvida: boolean) {
    try {
      await definirResolvida(marcacao!.id, resolvida ? hoje : null)
      await carregar()
    } catch (err) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(err)))
    }
  }

  function confirmarApagarMarcacao() {
    Alert.alert('Apagar esta marcação?', 'A marcação, os acompanhamentos e as fotos serão apagados. Não dá para desfazer. Se ela sarou, prefira "Marcar como resolvida" para manter o histórico.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          try {
            await apagarMarcacao(marcacao!.id, registros)
            router.back()
          } catch (err) {
            Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(err)))
          }
        },
      },
    ])
  }

  function confirmarApagarRegistro(r: RegistroMarcacao) {
    if (somenteLeitura) return
    Alert.alert(`Apagar o acompanhamento de ${dataParaExibicao(r.data)}?`, 'A medida, a anotação e a foto deste dia serão apagadas. Não dá para desfazer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          try {
            await apagarRegistro(r)
            await carregar()
          } catch (err) {
            Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(err)))
          }
        },
      },
    ])
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="cachorro" subtitulo={pet.nome} titulo={rotuloTipo(marcacao.tipo)} />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <AvisoOffline />
        <SilhuetaPet especie={especieDoMapa(pet.especie)} lado={marcacao.lado} pontos={[]} destaque={marcacao} descricao={`Local da marcação: ${rotuloRegiao(marcacao.regiao, marcacao.lado)}`} />

        <View style={estilos.resumo}>
          <Text style={estilos.resumoTitulo}>{rotuloRegiao(marcacao.regiao, marcacao.lado)}</Text>
          {marcacao.descricao ? <Text style={estilos.texto}>{marcacao.descricao}</Text> : null}
          <Text style={estilos.sub}>
            Notada em {dataParaExibicao(marcacao.notada_em)}
            {marcacao.resolvida_em ? ` · resolvida em ${dataParaExibicao(marcacao.resolvida_em)} (${e.dias} ${e.dias === 1 ? 'dia' : 'dias'})` : ` (${haQuantoTempo(e.dias)})`}
          </Text>
          {e.medida ? <Text style={estilos.medida}>{e.medida}</Text> : e.ultimoTamanho != null ? <Text style={estilos.medida}>Medida: {formatarTamanho(e.ultimoTamanho)}</Text> : null}
        </View>

        {comFoto.length >= 2 ? (
          <Tocavel accessibilityRole="button" onPress={() => router.push({ pathname: '/pet/[id]/corpo/[marcacao]/comparar', params: { id: pet.id, marcacao: marcacao.id } })} style={estilos.comparar}>
            <Text style={estilos.compararTexto}>Comparar fotos lado a lado</Text>
            <Icone nome="seta" size={16} cor={colors.black} />
          </Tocavel>
        ) : null}

        <View style={estilos.bloco}>
          <Text style={estilos.secao}>Acompanhamento</Text>
          {registros.length === 0 ? <Text style={estilos.sub}>Nenhum acompanhamento ainda. Registre o tamanho e uma foto para ter como comparar depois.</Text> : null}
          {doMaisNovo.map((r, i) => {
            const foto = r.foto_path ? fotos[r.foto_path] : undefined
            return (
              <Pressable
                key={r.id}
                accessibilityRole="button"
                accessibilityLabel={`${dataParaExibicao(r.data)}${r.tamanho_mm != null ? `, ${formatarTamanho(r.tamanho_mm)}` : ''}${r.observacao ? `. ${r.observacao}` : ''}`}
                accessibilityHint={somenteLeitura ? undefined : 'Segure para apagar'}
                onLongPress={() => confirmarApagarRegistro(r)}
                style={[estilos.registro, i > 0 && estilos.divisoria]}
              >
                <View style={estilos.flex}>
                  <Text style={estilos.registroData}>
                    {dataParaExibicao(r.data)}
                    {r.tamanho_mm != null ? ` · ${formatarTamanho(r.tamanho_mm)}` : ''}
                  </Text>
                  {r.observacao ? <Text style={estilos.texto}>{r.observacao}</Text> : null}
                </View>
                {foto ? <Image source={{ uri: foto }} style={estilos.miniatura} accessibilityLabel={`Foto de ${dataParaExibicao(r.data)}`} /> : r.foto_path ? <Icone nome="camera" size={18} cor={colors.textMuted} /> : null}
              </Pressable>
            )
          })}
          {registros.length > 0 && !somenteLeitura ? <Text style={estilos.sub}>Segure um item para apagar.</Text> : null}
        </View>

        <Text style={estilos.aviso}>{AVISO_MAPA}</Text>

        {somenteLeitura ? null : (
          <View style={estilos.acoes}>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => resolver(!marcacao.resolvida_em)}>
              <Text style={estilos.acao}>{marcacao.resolvida_em ? 'Reabrir marcação' : 'Marcar como resolvida'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={confirmarApagarMarcacao}>
              <Text style={[estilos.acao, estilos.perigo]}>Apagar</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      {marcacao.resolvida_em ? null : (
        <View style={estilos.rodape}>
          {somenteLeitura ? <Text style={estilos.leitura}>{motivoSomenteLeitura(limites?.dados, id)}</Text> : null}
          <BotaoPrimario
            titulo="Registrar acompanhamento"
            desabilitado={somenteLeitura}
            onPress={() => router.push({ pathname: '/pet/[id]/corpo/[marcacao]/registro', params: { id: pet.id, marcacao: marcacao.id } })}
          />
        </View>
      )}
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
  resumoTitulo: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  medida: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black, marginTop: 4 },
  texto: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.text },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  comparar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 54, paddingHorizontal: 18, borderRadius: 27, backgroundColor: colors.primarySurface },
  compararTexto: { flexShrink: 1, fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  bloco: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18, gap: 8 },
  secao: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2, color: colors.black, marginTop: 8 },
  registro: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  registroData: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  miniatura: { width: 64, height: 64, borderRadius: 14, backgroundColor: colors.disabled },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
  acoes: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 4 },
  acao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  perigo: { color: colors.danger },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, gap: 8 },
  leitura: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.warningText, textAlign: 'center' },
})
