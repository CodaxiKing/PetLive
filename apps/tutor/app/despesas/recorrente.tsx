import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Tocavel } from '../../src/components/Animacoes'
import { BotaoPrimario } from '../../src/components/BotaoPrimario'
import { Campo } from '../../src/components/Campo'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { CATEGORIAS, reais, type Categoria } from '../../src/despesas/despesas'
import { INTERVALOS, validarRecorrente, type IntervaloMeses, type Recorrente } from '../../src/despesas/recorrentes'
import { apagarRecorrente, carregarRecorrente, salvarRecorrente } from '../../src/despesas/recorrentesDados'
import { mensagemDeErro } from '../../src/lib/cacheOffline'
import { textoDeErro } from '../../src/lib/erros'
import { usePets } from '../../src/pets/PetsProvider'
import { dataParaExibicao, dataParaIso, hojeComoCampo } from '../../src/saude/types'
import { colors } from '../../src/theme/colors'
import { fontFamily } from '../../src/theme/typography'

/** Só dígitos -> centavos: "1990" = R$ 19,90. */
function centavosDe(texto: string): number {
  return Number(texto.replace(/\D/g, '').slice(0, 9) || '0')
}

/**
 * Despesa recorrente: nome, categoria, valor, de quanto em quanto tempo e o
 * próximo vencimento. Com ?id= edita e permite apagar.
 */
export default function TelaRecorrente() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const { pets, petAtivo } = usePets()
  const [categoria, setCategoria] = useState<Categoria>('plano_saude')
  const [descricao, setDescricao] = useState('')
  const [centavos, setCentavos] = useState(0)
  const [intervalo, setIntervalo] = useState<IntervaloMeses>(1)
  const [proxima, setProxima] = useState(hojeComoCampo())
  const [petId, setPetId] = useState<string | null>(pets.length > 1 ? null : (petAtivo?.id ?? null))
  const [original, setOriginal] = useState<Recorrente | null>(null)
  const [carregando, setCarregando] = useState(Boolean(id))
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!id) return
    carregarRecorrente(id)
      .then((r) => {
        if (!r) return
        setOriginal(r)
        setCategoria(r.categoria)
        setDescricao(r.descricao)
        setCentavos(r.valor_centavos)
        setIntervalo(r.intervalo_meses)
        setProxima(dataParaExibicao(r.proxima_em))
        setPetId(r.pet_id)
      })
      .catch(() => undefined)
      .finally(() => setCarregando(false))
  }, [id])

  async function salvar() {
    const proximaIso = dataParaIso(proxima)
    const problema = validarRecorrente({ descricao, valor_centavos: centavos, proxima_em: proximaIso })
    if (problema || !proximaIso) {
      Alert.alert('Falta um detalhe', problema ?? 'Confira a data.')
      return
    }
    setSalvando(true)
    try {
      await salvarRecorrente(id ?? null, {
        categoria,
        descricao: descricao.trim(),
        valor_centavos: centavos,
        intervalo_meses: intervalo,
        // O dia do vencimento acompanha a data escolhida.
        dia: Number(proximaIso.slice(8, 10)),
        proxima_em: proximaIso,
        pet_id: petId,
      })
      router.back()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  function apagar() {
    if (!original) return
    Alert.alert('Apagar esta recorrente?', `${original.descricao}. As despesas já lançadas continuam em Despesas.`, [
      { text: 'Manter', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => apagarRecorrente(original.id).then(() => router.back(), (e) => Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e)))),
      },
    ])
  }

  if (carregando) {
    return (
      <View style={[estilos.tela, estilos.centro]}>
        <ActivityIndicator color={colors.primaryDeep} />
      </View>
    )
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda icone="repetir" subtitulo="Despesas recorrentes" titulo={id ? 'Editar recorrente' : 'Nova recorrente'} />
      <ScrollView style={estilos.flex} contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Campo rotulo="Nome" placeholder="Ex.: plano de saúde" value={descricao} onChangeText={setDescricao} maxLength={80} />

        <View style={estilos.chips}>
          {CATEGORIAS.map((c) => (
            <Tocavel
              key={c.valor}
              accessibilityRole="radio"
              accessibilityState={{ selected: categoria === c.valor }}
              onPress={() => setCategoria(c.valor)}
              style={[estilos.chip, categoria === c.valor && { backgroundColor: c.cor, borderColor: c.cor }]}
            >
              <Text style={estilos.chipTexto}>{c.rotulo}</Text>
            </Tocavel>
          ))}
        </View>

        <View style={estilos.valor}>
          <Text style={estilos.rotulo}>Valor de cada vez</Text>
          <TextInput
            value={centavos ? reais(centavos) : ''}
            onChangeText={(t) => setCentavos(centavosDe(t))}
            placeholder="R$ 0,00"
            placeholderTextColor={colors.textMuted}
            keyboardType="number-pad"
            accessibilityLabel="Valor de cada vez"
            style={estilos.valorTexto}
          />
        </View>

        <View style={estilos.bloco}>
          <Text style={estilos.rotulo}>Repete</Text>
          <View style={estilos.chips}>
            {INTERVALOS.map((i) => (
              <Tocavel
                key={i.valor}
                accessibilityRole="radio"
                accessibilityState={{ selected: intervalo === i.valor }}
                onPress={() => setIntervalo(i.valor)}
                style={[estilos.chipClaro, intervalo === i.valor && estilos.chipAtivo]}
              >
                <Text style={[estilos.chipTexto, intervalo === i.valor && estilos.chipTextoAtivo]}>{i.rotulo}</Text>
              </Tocavel>
            ))}
          </View>
        </View>

        <Campo rotulo="Próximo vencimento" mascara="data" placeholder="DD/MM/AAAA" value={proxima} onChangeText={setProxima} maxLength={10} />

        <View style={estilos.bloco}>
          <Text style={estilos.rotulo}>Pet</Text>
          <View style={estilos.chips}>
            {pets.length > 1 ? (
              <Tocavel accessibilityRole="radio" accessibilityState={{ selected: petId === null }} onPress={() => setPetId(null)} style={[estilos.chipClaro, petId === null && estilos.chipAtivo]}>
                <Text style={[estilos.chipTexto, petId === null && estilos.chipTextoAtivo]}>Todos</Text>
              </Tocavel>
            ) : null}
            {pets.map((p) => (
              <Tocavel key={p.id} accessibilityRole="radio" accessibilityState={{ selected: petId === p.id }} onPress={() => setPetId(p.id)} style={[estilos.chipClaro, petId === p.id && estilos.chipAtivo]}>
                <Text style={[estilos.chipTexto, petId === p.id && estilos.chipTextoAtivo]}>{p.nome}</Text>
              </Tocavel>
            ))}
          </View>
        </View>

        <Text style={estilos.nota}>Só registro: o PetLive não paga nem cobra. Você lança cada despesa quando ela acontecer.</Text>

        {original ? (
          <Tocavel accessibilityRole="button" onPress={apagar} style={estilos.apagar}>
            <Text style={estilos.apagarTexto}>Apagar recorrente</Text>
          </Tocavel>
        ) : null}
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Salvar recorrente" carregando={salvando} onPress={salvar} />
      </View>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  centro: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 9, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, borderColor: '#E1E6EE', backgroundColor: colors.white },
  chipClaro: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.white },
  chipAtivo: { backgroundColor: colors.black },
  chipTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  chipTextoAtivo: { color: colors.white },
  valor: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 20 },
  rotulo: { fontFamily: fontFamily.semiBold, fontSize: 13, color: '#566070' },
  valorTexto: { fontFamily: fontFamily.bold, fontSize: 40, letterSpacing: -1, color: colors.black, paddingVertical: 2 },
  bloco: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 12, paddingHorizontal: 16, gap: 8 },
  nota: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: '#566070' },
  apagar: { alignSelf: 'flex-start', paddingVertical: 8 },
  apagarTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: '#B3173A' },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
})
