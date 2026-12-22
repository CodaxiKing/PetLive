import { useEffect, useState } from 'react'
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../../../../src/components/HeroiOnda'
import { mensagemDeErro } from '../../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../../src/lib/erros'
import { useEstadoPlano } from '../../../../../src/lib/plano'
import { usePets } from '../../../../../src/pets/PetsProvider'
import { dataParaExibicao } from '../../../../../src/pets/types'
import { carregarMarcacao, urlsFotosCorpo } from '../../../../../src/saude/corpo'
import { AVISO_MAPA, formatarTamanho, fotosDaMarcacao, parInicial, rotuloRegiao, rotuloTipo, type Marcacao, type RegistroMarcacao } from '../../../../../src/saude/corpoRegras'
import { colors } from '../../../../../src/theme/colors'
import { fontFamily } from '../../../../../src/theme/typography'

type Foto = RegistroMarcacao & { foto_path: string }

/**
 * Comparador de fotos de uma marcação (Premium): duas fotos lado a lado,
 * com a data e a medida de cada uma. O tutor escolhe quais comparar; a
 * tela não diz o que mudou.
 */
export default function CompararFotos() {
  const { id, marcacao: marcacaoId } = useLocalSearchParams<{ id: string; marcacao: string }>()
  const { pets } = usePets()
  const { plano, carregando: carregandoPlano } = useEstadoPlano()
  const pet = pets.find((p) => p.id === id) ?? null

  const [marcacao, setMarcacao] = useState<Marcacao | null>(null)
  const [fotos, setFotos] = useState<Foto[] | null>(null)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string | null>(null)
  const [antes, setAntes] = useState<string | null>(null)
  const [depois, setDepois] = useState<string | null>(null)
  const premium = plano === 'premium'

  useEffect(() => {
    if (!id || !marcacaoId || !premium) return
    let vivo = true
    carregarMarcacao(marcacaoId).then(
      (dados) => {
        if (!vivo) return
        if (!dados || dados.marcacao.pet_id !== id) return setErro('Esta marcação não está mais disponível.')
        const lista = fotosDaMarcacao(dados.registros)
        const par = parInicial(lista)
        setMarcacao(dados.marcacao)
        setFotos(lista)
        setAntes(par?.antes ?? null)
        setDepois(par?.depois ?? null)
        urlsFotosCorpo(lista.map((f) => f.foto_path)).then((u) => vivo && setUrls(u), () => vivo && setErro('Não deu para carregar as fotos. Confira a internet.'))
      },
      (e) => vivo && setErro(mensagemDeErro(textoDeErro(e))),
    )
    return () => {
      vivo = false
    }
  }, [id, marcacaoId, premium])

  if (!pet) return <View style={estilos.tela} />

  if (!premium) {
    return (
      <View style={estilos.tela}>
        <HeroiOnda icone="imagem" subtitulo={pet.nome} titulo="Comparar fotos" />
        <View style={estilos.centro}>
          {carregandoPlano ? (
            <ActivityIndicator color={colors.primaryDeep} />
          ) : (
            <>
              <Text style={estilos.titulo}>Comparador de fotos é do Premium</Text>
              <Text style={estilos.texto}>Veja duas fotos da mesma marcação lado a lado, com a data e a medida de cada uma. As fotos e o histórico continuam disponíveis no plano grátis.</Text>
              <BotaoPrimario titulo="Conhecer o Premium" onPress={() => router.push('/premium')} />
            </>
          )}
        </View>
      </View>
    )
  }

  const lista = fotos ?? []
  const quadro = (titulo: string, escolhido: string | null) => {
    const foto = lista.find((f) => f.id === escolhido)
    const url = foto ? urls[foto.foto_path] : undefined
    return (
      <View style={estilos.quadro}>
        <Text style={estilos.quadroTitulo}>{titulo}</Text>
        {url ? (
          <Image source={{ uri: url }} style={estilos.foto} resizeMode="cover" accessibilityLabel={`${titulo}: foto de ${foto ? dataParaExibicao(foto.data) : ''}`} />
        ) : (
          <View style={[estilos.foto, estilos.espera]}>{foto ? <ActivityIndicator color={colors.primaryDeep} /> : null}</View>
        )}
        <Text style={estilos.data}>{foto ? dataParaExibicao(foto.data) : '—'}</Text>
        <Text style={estilos.sub}>{foto?.tamanho_mm != null ? formatarTamanho(foto.tamanho_mm) : 'Sem medida'}</Text>
      </View>
    )
  }

  const fileira = (titulo: string, escolhido: string | null, escolher: (id: string) => void) => (
    <View style={estilos.fileira}>
      <Text style={estilos.secao}>{titulo}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.miniaturas}>
        {lista.map((f) => {
          const url = urls[f.foto_path]
          const marcada = f.id === escolhido
          return (
            <Pressable key={f.id} accessibilityRole="radio" accessibilityState={{ checked: marcada }} accessibilityLabel={`Foto de ${dataParaExibicao(f.data)}`} onPress={() => escolher(f.id)} style={[estilos.miniatura, marcada && estilos.miniaturaMarcada]}>
              {url ? <Image source={{ uri: url }} style={estilos.miniaturaImagem} /> : <View style={[estilos.miniaturaImagem, estilos.espera]} />}
              <Text style={[estilos.miniaturaData, marcada && estilos.miniaturaDataMarcada]}>{dataParaExibicao(f.data).slice(0, 5)}</Text>
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="imagem" subtitulo={marcacao ? `${pet.nome} · ${rotuloTipo(marcacao.tipo)}` : pet.nome} titulo="Comparar fotos" />
      {fotos == null ? (
        <View style={estilos.centro}>{erro ? <Text style={estilos.erro}>{erro}</Text> : <ActivityIndicator color={colors.primaryDeep} />}</View>
      ) : lista.length < 2 ? (
        <View style={estilos.centro}>
          <Text style={estilos.texto}>São necessárias pelo menos duas fotos desta marcação para comparar.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
          {marcacao ? <Text style={estilos.sub}>{rotuloRegiao(marcacao.regiao, marcacao.lado)}</Text> : null}
          {erro ? <Text style={estilos.erro}>{erro}</Text> : null}
          <View style={estilos.lado}>
            {quadro('Esquerda', antes)}
            {quadro('Direita', depois)}
          </View>
          {fileira('Foto da esquerda', antes, setAntes)}
          {fileira('Foto da direita', depois, setDepois)}
          <Text style={estilos.aviso}>Distância, ângulo e luz diferentes mudam a aparência na foto. {AVISO_MAPA}</Text>
        </ScrollView>
      )}
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
  titulo: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black, textAlign: 'center' },
  texto: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21, color: colors.textMuted, textAlign: 'center' },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center' },
  conteudo: { paddingHorizontal: 20, paddingBottom: 32, gap: 14 },
  lado: { flexDirection: 'row', gap: 10 },
  quadro: { flex: 1, minWidth: 0, backgroundColor: colors.surface, borderRadius: 24, padding: 10, gap: 4 },
  quadroTitulo: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.textMuted },
  foto: { width: '100%', aspectRatio: 3 / 4, borderRadius: 14, backgroundColor: colors.disabled },
  espera: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.disabled },
  data: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black, marginTop: 4 },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  fileira: { gap: 8 },
  secao: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2, color: colors.black, marginTop: 8 },
  miniaturas: { gap: 8, paddingRight: 8 },
  miniatura: { padding: 4, borderRadius: 16, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', gap: 2 },
  miniaturaMarcada: { borderColor: colors.black },
  miniaturaImagem: { width: 60, height: 60, borderRadius: 12 },
  miniaturaData: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.textMuted },
  miniaturaDataMarcada: { fontFamily: fontFamily.bold, color: colors.black },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
})
