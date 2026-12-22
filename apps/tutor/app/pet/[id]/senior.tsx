import { Aviso, Linha, Lista, SecaoRotulo } from '../../../src/components/Design'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { Interruptor } from '../../../src/components/Interruptor'
import type { Lembrete } from '../../../src/lembretes/types'
import { usePets } from '../../../src/pets/PetsProvider'
import { ligarLembrete, rotinaSenior } from '../../../src/pets/senior'
import { idadeEmAnos } from '../../../src/pets/types'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'
import { textoDeErro } from '../../../src/lib/erros'

const ROTULOS: Record<string, { titulo: string; detalhe: (l: Lembrete) => string }> = {
  senior_consulta: { titulo: 'Consulta a cada 6 meses', detalhe: (l) => `Próxima: ${dataCurta(l.proxima_em)}` },
  senior_pesagem: { titulo: 'Pesagem todo mês', detalhe: (l) => `Aviso no dia ${new Date(l.proxima_em).getDate()}` },
  senior_exames: { titulo: 'Exames de rotina', detalhe: () => 'Pergunte ao veterinário quais' },
}
const ORDEM = ['senior_consulta', 'senior_pesagem', 'senior_exames']

function dataCurta(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
}

/**
 * Pet sênior (protótipo PetIdoso): a rotina adaptada para a idade, com cada
 * lembrete desligável, os sinais para observar e a entrada da escala de
 * qualidade de vida (que só fica aqui, junto do aviso do veterinário).
 */
export default function TelaSenior() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null
  const [rotina, setRotina] = useState<Lembrete[] | null>(null)

  useFocusEffect(
    useCallback(() => {
      if (!id) return
      rotinaSenior(id).then(setRotina, () => setRotina([]))
    }, [id]),
  )

  if (!pet) return <View style={estilos.tela} />
  const da = pet.sexo === 'femea' ? 'a' : 'o'

  async function alternar(l: Lembrete) {
    setRotina((atual) => atual?.map((x) => (x.id === l.id ? { ...x, ativo: !l.ativo } : x)) ?? null)
    try {
      await ligarLembrete(l.id, !l.ativo)
    } catch (e) {
      setRotina((atual) => atual?.map((x) => (x.id === l.id ? { ...x, ativo: l.ativo } : x)) ?? null)
      Alert.alert('Não deu para mudar', textoDeErro(e))
    }
  }

  const itens = (rotina ?? []).slice().sort((a, b) => ORDEM.indexOf(a.rotina_item ?? '') - ORDEM.indexOf(b.rotina_item ?? ''))

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="coracao" subtitulo={[pet.nome, idadeEmAnos(pet.nascimento)].filter(Boolean).join(' · ')} titulo="Pet sênior" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <Aviso tom="azul" icone="coracao" titulo="Rotina adaptada para a idade" sub={`Ajustamos os lembretes. Converse com o veterinário sobre o que faz sentido para ${da} ${pet.nome}.`} />
        {rotina && itens.length === 0 ? null : <SecaoRotulo texto="Rotina" />}
        {rotina === null ? (
          <ActivityIndicator color={colors.primaryDeep} />
        ) : itens.length === 0 ? null : (
          <Lista>
            {itens.map((l) => {
              const r = ROTULOS[l.rotina_item ?? '']
              if (!r) return null
              return <Linha key={l.id} titulo={r.titulo} sub={l.ativo ? r.detalhe(l) : 'Desligado'} direita={<Interruptor ligado={l.ativo} rotulo={r.titulo} onToggle={() => alternar(l)} />} />
            })}
          </Lista>
        )}
        <SecaoRotulo texto="Acompanhe" />
        <Lista>
          <Linha icone="olho" tom="atencao" titulo="Sinais para observar" sub="Apetite, sede, mobilidade e sono" />
          <Linha icone="coracao" tom="saude" titulo="Escala de qualidade de vida" sub="Para conversar com o veterinário" onPress={() => router.push({ pathname: '/pet/[id]/qualidade-de-vida', params: { id: pet.id } })} />
        </Lista>
        <Text style={estilos.nota}>Os remédios contínuos seguem normalmente. A condição sênior vem da idade e não dá para desligar.</Text>
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 32, gap: 12 },
  nota: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: '#566070' },
})
