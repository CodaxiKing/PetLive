import { useCallback, useRef, useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { textoDeErro } from '../../../src/lib/erros'
import { Surgir } from '../../../src/components/Animacoes'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { Icone } from '../../../src/components/Icone'
import { AvatarPet } from '../../../src/pets/AvatarPet'
import { BORDAS, bordaLiberada, definirBorda, type DesenhoBorda } from '../../../src/pets/bordas'
import { CONQUISTAS, conferirConquistas, type EstadoConquistas } from '../../../src/pets/conquistas'
import { usePets } from '../../../src/pets/PetsProvider'
import { abrirPremium, convidarPremium } from '../../../src/premium/convite'
import { colors } from '../../../src/theme/colors'
import { shadow } from '../../../src/theme/tokens'
import { fontFamily } from '../../../src/theme/typography'

/**
 * Conquistas e bordas do pet (BUSINESS.md 5.46). As conquistas são marcos que
 * ficam para sempre; algumas liberam uma borda para a foto do pet e o
 * Premium abre a coleção inteira. Sem ranking, sem pontos e sem cobrança.
 */
export default function TelaConquistas() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets, petsMemoria, recarregar } = usePets()
  const pet = [...pets, ...petsMemoria].find((p) => p.id === id) ?? null
  const [estado, setEstado] = useState<EstadoConquistas | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [borda, setBorda] = useState<string | null>(null)
  const salvando = useRef(false)

  useFocusEffect(
    useCallback(() => {
      if (!id) return
      let vivo = true
      conferirConquistas(id).then(
        (dados) => {
          if (!vivo) return
          setErro(null)
          setEstado(dados)
          setBorda(dados.borda)
        },
        (e) => {
          if (vivo) setErro(textoDeErro(e))
        },
      )
      return () => {
        vivo = false
      }
    }, [id]),
  )

  const conquistadas = new Set(estado?.conquistas.keys() ?? [])
  const premium = estado?.premium ?? false
  const bordaAtual = borda ?? pet?.borda ?? 'nenhuma'
  const artigo = pet?.sexo === 'femea' ? 'a' : 'o'

  async function escolher(desenho: DesenhoBorda) {
    if (!pet || !estado || salvando.current || desenho.chave === bordaAtual) return
    if (!bordaLiberada(desenho, conquistadas, premium)) {
      if (desenho.premium) {
        convidarPremium('bordas')
        return
      }
      const conquista = CONQUISTAS.find((c) => c.chave === desenho.conquista)
      Alert.alert(`Borda ${desenho.nome}`, `Libere com a conquista "${conquista?.rotulo}": ${conquista?.como.toLowerCase()}. Ou tenha todas as bordas com o Premium.`, [
        { text: 'Entendi', style: 'cancel' },
        { text: 'Conhecer o Premium', onPress: () => abrirPremium('bordas') },
      ])
      return
    }
    const anterior = bordaAtual
    salvando.current = true
    setBorda(desenho.chave)
    try {
      await definirBorda(pet.id, desenho.chave)
      // As outras telas leem a borda da lista de pets.
      recarregar().catch(() => undefined)
    } catch (e) {
      setBorda(anterior)
      Alert.alert('Não deu para trocar a borda', textoDeErro(e))
    } finally {
      salvando.current = false
    }
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda subtitulo={pet?.nome ?? 'Pet'} titulo="Conquistas e bordas" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        {erro ? (
          <Text style={estilos.aviso} accessibilityRole="alert">
            Não deu para conferir as conquistas agora. {erro}
          </Text>
        ) : null}

        {estado?.novas.length ? (
          <View style={estilos.nova} accessible accessibilityRole="alert">
            <Text style={estilos.novaTitulo}>{estado.novas.length === 1 ? 'Nova conquista' : `${estado.novas.length} novas conquistas`}</Text>
            <Text style={estilos.novaTexto}>
              {CONQUISTAS.filter((c) => estado.novas.includes(c.chave)).map((c) => c.rotulo).join(' · ')}
            </Text>
          </View>
        ) : null}

        {pet ? (
          <View style={estilos.previa}>
            <AvatarPet especie={pet.especie} foto={pet.foto_url} size={132} borda={bordaAtual} />
            <Text style={estilos.previaTexto}>
              {estado ? `${conquistadas.size} de ${CONQUISTAS.length} conquistas` : 'Conferindo as conquistas…'}
            </Text>
          </View>
        ) : null}

        <Text accessibilityRole="header" style={estilos.secao}>Bordas da foto</Text>
        <View style={estilos.grade}>
          {BORDAS.map((b) => {
            const liberada = estado ? bordaLiberada(b, conquistadas, premium) : b.chave === bordaAtual
            const escolhida = b.chave === bordaAtual
            const requisito = b.premium ? 'Premium' : CONQUISTAS.find((c) => c.chave === b.conquista)?.rotulo
            return (
              <Pressable
                key={b.chave}
                accessibilityRole="radio"
                accessibilityState={{ checked: escolhida, disabled: !estado }}
                accessibilityLabel={`Borda ${b.nome}${liberada ? '' : `, bloqueada: ${requisito}`}`}
                disabled={!estado}
                onPress={() => escolher(b)}
                style={estilos.celula}
              >
                <View style={[estilos.amostraCaixa, escolhida && estilos.amostraEscolhida]}>
                  <View style={!liberada && estilos.apagada}>
                    {pet ? <AvatarPet especie={pet.especie} foto={pet.foto_url} size={64} borda={b.chave} /> : null}
                  </View>
                  {!liberada ? (
                    <View style={estilos.cadeado}>
                      <Icone nome="escudo" size={12} cor={colors.white} espessura={2.2} />
                    </View>
                  ) : null}
                </View>
                <Text style={estilos.rotulo} numberOfLines={1}>{b.nome}</Text>
                {!liberada && requisito ? (
                  <Text style={[estilos.como, b.premium && estilos.comoPremium]} numberOfLines={2}>{requisito}</Text>
                ) : null}
              </Pressable>
            )
          })}
        </View>
        {estado && !premium ? (
          <Pressable accessibilityRole="button" onPress={() => convidarPremium('bordas')} style={estilos.premium}>
            <Text style={estilos.premiumTitulo}>Todas as bordas com o Premium</Text>
            <Text style={estilos.premiumTexto}>As bordas de conquista continuam grátis: é só cuidar d{artigo} {pet?.nome ?? 'pet'}.</Text>
          </Pressable>
        ) : null}

        <Text accessibilityRole="header" style={estilos.secao}>Conquistas</Text>
        <View style={estilos.grade}>
          {CONQUISTAS.map((c, i) => {
            const em = estado?.conquistas.get(c.chave)
            const libera = BORDAS.find((b) => b.conquista === c.chave)
            return (
              <Surgir key={c.chave} indice={Math.min(i, 5)} style={estilos.celula}>
                <View
                  accessible
                  accessibilityLabel={`${c.rotulo}: ${em ? `conquistada em ${new Date(em).toLocaleDateString('pt-BR')}` : `ainda não. ${c.como}`}${libera ? `. Libera a borda ${libera.nome}` : ''}`}
                  style={[estilos.circulo, { backgroundColor: em ? c.fundo : '#F3F5F8' }]}
                >
                  <Icone nome={c.icone} size={30} cor={em ? colors.black : '#C3C9D3'} espessura={2} />
                </View>
                <Text style={[estilos.rotulo, !em && estilos.rotuloApagado]} numberOfLines={2}>{c.rotulo}</Text>
                <Text style={estilos.como} numberOfLines={3}>
                  {em ? new Date(em).toLocaleDateString('pt-BR') : c.como}
                </Text>
                {libera ? <Text style={estilos.libera} numberOfLines={1}>Borda {libera.nome}</Text> : null}
              </Surgir>
            )
          })}
        </View>
        <Text style={estilos.nota}>
          Conquistas são lembranças do cuidado e ficam para sempre. Não há ranking nem pontos, e ninguém é cobrado por elas.
        </Text>
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 32, gap: 18 },
  aviso: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.danger },
  nova: { backgroundColor: colors.black, borderRadius: 24, padding: 18, gap: 4 },
  novaTitulo: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.white },
  novaTexto: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.8)' },
  previa: { alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: 28, paddingVertical: 22, ...shadow.card },
  previaTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: '#566070' },
  secao: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black, marginTop: 4 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 },
  celula: { width: '33.33%', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  amostraCaixa: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  amostraEscolhida: { borderColor: colors.black },
  apagada: { opacity: 0.4 },
  cadeado: { position: 'absolute', right: 4, bottom: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: '#566070', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.background },
  circulo: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  rotulo: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.black, textAlign: 'center' },
  rotuloApagado: { color: '#8A93A3' },
  como: { fontFamily: fontFamily.regular, fontSize: 11, lineHeight: 14, color: '#8A93A3', textAlign: 'center', marginTop: -2 },
  comoPremium: { fontFamily: fontFamily.bold, color: colors.premiumText },
  libera: { fontFamily: fontFamily.bold, fontSize: 11, color: colors.primaryDeep, textAlign: 'center' },
  premium: { backgroundColor: colors.premiumSurface, borderRadius: 24, padding: 18, gap: 4 },
  premiumTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.premiumText },
  premiumTexto: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19, color: colors.text },
  nota: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: '#566070', backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden', padding: 18 },
})
