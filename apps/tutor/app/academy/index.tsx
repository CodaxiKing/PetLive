import { PILULA } from '../../src/components/Design'
import { Icone } from '../../src/components/Icone'
import { Campo } from '../../src/components/Campo'
import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { BookmarkSimple } from 'phosphor-react-native/src/icons/BookmarkSimple'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { condicoesAtivas, useArtigos, useSalvos } from '../../src/academy/dados'
import { oPet } from '../../src/pets/artigo'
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
      <HeroiOnda icone="livro" titulo="PetLive Academy" subtitulo="Aprenda a cuidar melhor, sem internet também" />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Campo
            rotulo="Buscar" icone={<Icone nome="busca" size={22} />}
            value={busca}
            onChangeText={setBusca}
            placeholder="Ex.: vacina, dentes, filhote..."
            autoCorrect={false}
            returnKeyType="search"
          />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.chips}>
          {[{ valor: null, rotulo: 'Todos' } as const, ...CATEGORIAS, { valor: 'salvos', rotulo: 'Salvos' } as const].map((c) => (
            <Pressable key={c.rotulo} accessibilityRole="button" accessibilityState={{ selected: categoria === c.valor }} onPress={() => setCategoria(c.valor)} style={[estilos.chip, categoria === c.valor && estilos.chipAtivo]}>
              <Text style={[estilos.chipTexto, categoria === c.valor && estilos.chipTextoAtivo]}>{c.rotulo}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {!filtrando && pet && paraOPet.length ? (
          <>
            <Text style={estilos.secao}>Para {oPet(pet)}</Text>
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
  chips: { gap: 8, paddingRight: 24 },
  chip: PILULA.base,
  chipAtivo: PILULA.ativa,
  chipTexto: PILULA.texto,
  chipTextoAtivo: PILULA.textoAtivo,
  secao: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2, color: colors.black, marginTop: 8 },
  cartao: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 4 },
  cartaoTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cartaoCategoria: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.primaryDeep },
  cartaoTitulo: { fontFamily: fontFamily.bold, fontSize: 16, lineHeight: 21, color: colors.black },
  cartaoResumo: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19, color: colors.textMuted },
  vazio: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted, backgroundColor: colors.surface, borderRadius: 24, padding: 16 },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
})
