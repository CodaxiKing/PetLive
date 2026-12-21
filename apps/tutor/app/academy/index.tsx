import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { BookmarkSimple } from 'phosphor-react-native/src/icons/BookmarkSimple'
import { MagnifyingGlass } from 'phosphor-react-native/src/icons/MagnifyingGlass'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { condicoesAtivas, useArtigos, useSalvos } from '../../src/academy/dados'
import { AVISO_ACADEMY, CATEGORIAS, artigosParaOPet, buscarArtigos, idadeEmMeses, rotuloCategoria, type Artigo, type Categoria } from '../../src/academy/regras'
import { usePets } from '../../src/pets/PetsProvider'
import { colors } from '../../src/theme/colors'
import { fontFamily } from '../../src/theme/typography'

function Cartao({ artigo, salvo }: { artigo: Artigo; salvo: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${artigo.titulo}. ${artigo.resumo}. ${artigo.minutos} minutos de leitura`}
      onPress={() => router.push({ pathname: '/academy/[id]', params: { id: artigo.id } })}
      style={({ pressed }) => [estilos.cartao, pressed && { opacity: 0.7 }]}
    >
      <View style={estilos.cartaoTopo}>
        <Text style={estilos.cartaoCategoria}>
          {rotuloCategoria(artigo.categoria)} · {artigo.minutos} min
        </Text>
        {salvo ? <BookmarkSimple size={16} weight="fill" color={colors.primaryDeep} /> : null}
      </View>
      <Text style={estilos.cartaoTitulo}>{artigo.titulo}</Text>
      <Text style={estilos.cartaoResumo} numberOfLines={2}>
        {artigo.resumo}
      </Text>
    </Pressable>
  )
}

/**
 * PetLive Academy (board "Academy: biblioteca com categorias, busca e
 * leitura offline" e "conteúdo por espécie, raça, idade e condição").
 */
export default function Academy() {
  const { pet: petId } = useLocalSearchParams<{ pet?: string }>()
  const { pets, petAtivo } = usePets()
  const pet = pets.find((p) => p.id === petId) ?? petAtivo
  const artigos = useArtigos()
  const { salvos } = useSalvos()
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState<Categoria | 'salvos' | null>(null)
  const [condicoes, setCondicoes] = useState<string[]>([])

  useEffect(() => {
    if (!pet) return
    let vivo = true
    condicoesAtivas(pet.id).then((c) => vivo && setCondicoes(c))
    return () => {
      vivo = false
    }
  }, [pet])

  const paraOPet = useMemo(
    () => (pet ? artigosParaOPet(artigos, { especie: pet.especie, idadeMeses: idadeEmMeses(pet.nascimento, new Date()), raca: pet.raca, condicoes }) : []),
    [artigos, pet, condicoes],
  )
  const lista = useMemo(() => {
    if (categoria === 'salvos') return buscarArtigos(artigos, busca, null).filter((a) => salvos.includes(a.id))
    const daEspecie = pet ? artigos.filter((a) => a.especies.length === 0 || a.especies.includes(pet.especie)) : artigos
    return buscarArtigos(daEspecie, busca, categoria)
  }, [artigos, busca, categoria, salvos, pet])

  const filtrando = Boolean(busca.trim()) || categoria != null

  return (
    <View style={estilos.tela}>
      <HeroiOnda titulo="PetLive Academy" subtitulo="Aprenda a cuidar melhor, sem internet também" />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={estilos.busca}>
          <MagnifyingGlass size={20} color={colors.black} />
          <TextInput
            value={busca}
            onChangeText={setBusca}
            placeholder="Buscar: vacina, dentes, filhote..."
            placeholderTextColor={colors.textMuted}
            style={estilos.buscaCampo}
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Buscar artigos"
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.chips}>
          {[{ valor: null, rotulo: 'Todos' } as const, ...CATEGORIAS, { valor: 'salvos', rotulo: 'Salvos' } as const].map((c) => (
            <Pressable key={c.rotulo} accessibilityRole="button" accessibilityState={{ selected: categoria === c.valor }} onPress={() => setCategoria(c.valor)} style={[estilos.chip, categoria === c.valor && estilos.chipAtivo]}>
              <Text style={[estilos.chipTexto, categoria === c.valor && estilos.chipTextoAtivo]}>{c.rotulo}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {!filtrando && pet && paraOPet.length ? (
          <>
            <Text style={estilos.secao}>Para o {pet.nome}</Text>
            {paraOPet.map((a) => (
              <Cartao key={a.id} artigo={a} salvo={salvos.includes(a.id)} />
            ))}
            <Text style={estilos.secao}>Todos os artigos</Text>
          </>
        ) : null}

        {lista.length === 0 ? (
          <Text style={estilos.vazio}>{categoria === 'salvos' ? 'Toque em "Salvar" num artigo para guardá-lo aqui.' : 'Nenhum artigo com essa busca.'}</Text>
        ) : (
          lista.map((a) => <Cartao key={a.id} artigo={a} salvo={salvos.includes(a.id)} />)
        )}

        <Text style={estilos.aviso}>{AVISO_ACADEMY}</Text>
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  busca: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, borderRadius: 26, paddingHorizontal: 18, backgroundColor: colors.surface },
  buscaCampo: { flex: 1, fontFamily: fontFamily.medium, fontSize: 15, color: colors.black },
  chips: { gap: 8, paddingRight: 24 },
  chip: { minHeight: 40, justifyContent: 'center', borderRadius: 999, paddingHorizontal: 14, backgroundColor: colors.white },
  chipAtivo: { backgroundColor: colors.black, borderColor: colors.black },
  chipTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  chipTextoAtivo: { color: colors.white },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  cartao: { backgroundColor: colors.surface, borderRadius: 22, padding: 16, gap: 4 },
  cartaoTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cartaoCategoria: { fontFamily: fontFamily.semiBold, fontSize: 12, color: colors.primaryDeep },
  cartaoTitulo: { fontFamily: fontFamily.bold, fontSize: 16, lineHeight: 21, color: colors.black },
  cartaoResumo: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19, color: colors.textMuted },
  vazio: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted, backgroundColor: colors.surface, borderRadius: 20, padding: 16 },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted },
})
