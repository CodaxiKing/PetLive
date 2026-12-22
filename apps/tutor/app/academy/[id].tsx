import { useEffect } from 'react'
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { BookmarkSimple } from 'phosphor-react-native/src/icons/BookmarkSimple'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { useArtigos, useSalvos } from '../../src/academy/dados'
import { AVISO_ACADEMY, rotuloCategoria, textoRevisaoArtigo } from '../../src/academy/regras'
import { registrarEvento } from '../../src/lib/eventos'
import { estaOffline } from '../../src/lib/cacheOffline'
import { colors } from '../../src/theme/colors'
import { fontFamily } from '../../src/theme/typography'

/** Leitura de um artigo da Academy, sem internet também. */
export default function ArtigoAcademy() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const artigos = useArtigos()
  const { salvos, alternar } = useSalvos()
  const artigo = artigos.find((a) => a.id === id) ?? null
  const salvo = artigo ? salvos.includes(artigo.id) : false

  useEffect(() => {
    if (id) registrarEvento('guia_aberto', { guia: `academy:${id}`, offline: estaOffline() })
  }, [id])

  if (!artigo) {
    return (
      <View style={estilos.tela}>
        <HeroiOnda icone="livro" titulo="Artigo" />
        <View style={estilos.conteudo}>
          <Text style={estilos.p}>Este artigo não está mais disponível.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={estilos.acao}>
            <Text style={estilos.acaoTexto}>Voltar</Text>
          </Pressable>
        </View>
      </View>
    )
  }

  const compartilhar = () => {
    const texto = [artigo.titulo, '', artigo.resumo, '', 'Leia no app PetLive, na Academy.'].join('\n')
    Share.share({ message: texto }).catch(() => undefined)
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="livro" titulo={artigo.titulo} subtitulo={`${rotuloCategoria(artigo.categoria)} · ${artigo.minutos} min de leitura`} />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <View style={estilos.botoes}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: salvo }} onPress={() => alternar(artigo.id)} style={[estilos.botao, salvo && estilos.botaoAtivo]}>
            <BookmarkSimple size={18} weight={salvo ? 'fill' : 'regular'} color={salvo ? colors.white : colors.black} />
            <Text style={[estilos.botaoTexto, salvo && estilos.botaoTextoAtivo]}>{salvo ? 'Salvo' : 'Salvar'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={compartilhar} style={estilos.botao}>
            <Text style={estilos.botaoTexto}>Compartilhar</Text>
          </Pressable>
        </View>
        <Text style={estilos.resumo}>{artigo.resumo}</Text>
        {artigo.corpo.map((b, i) =>
          b.tipo === 'titulo' ? (
            <Text key={i} style={estilos.titulo} accessibilityRole="header">
              {b.texto}
            </Text>
          ) : b.tipo === 'lista' ? (
            <View key={i} style={estilos.lista}>
              {b.itens.map((item, j) => (
                <View key={j} style={estilos.item}>
                  <Text style={estilos.marcador}>•</Text>
                  <Text style={[estilos.p, estilos.flex]}>{item}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text key={i} style={estilos.p}>
              {b.texto}
            </Text>
          ),
        )}
        <Text style={estilos.aviso}>{textoRevisaoArtigo(artigo)}</Text>
        <Text style={estilos.aviso}>{AVISO_ACADEMY}</Text>
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 48, gap: 12 },
  flex: { flex: 1 },
  botoes: { flexDirection: 'row', gap: 8 },
  botao: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 14, backgroundColor: colors.white },
  botaoAtivo: { backgroundColor: colors.black, borderColor: colors.black },
  botaoTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  botaoTextoAtivo: { color: colors.white },
  resumo: { fontFamily: fontFamily.semiBold, fontSize: 16, lineHeight: 23, color: colors.black },
  titulo: { fontFamily: fontFamily.bold, fontSize: 17, color: colors.black, marginTop: 6 },
  p: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 23, color: colors.text },
  lista: { gap: 6 },
  item: { flexDirection: 'row', gap: 8 },
  marcador: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 23, color: colors.primaryDeep },
  acao: { minHeight: 44, justifyContent: 'center' },
  acaoTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
})
