import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { Campo } from '../../../../src/components/Campo'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { carregarDietas, encerrarDieta, salvarDieta } from '../../../../src/alimentacao/dietas'
import {
  ABORDAGENS,
  DIETAS_COMUNS,
  TIPOS_PROFISSIONAL,
  rotuloAbordagem,
  rotuloProfissional,
  validarDieta,
  type Dieta,
  type DietaRascunho,
} from '../../../../src/alimentacao/meta'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { useLimitesPlano } from '../../../../src/premium/useLimitesPlano'
import { dataParaExibicao, dataParaIso, hojeComoCampo } from '../../../../src/saude/types'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

type Form = Omit<DietaRascunho, 'inicio' | 'revisarEm'> & { inicio: string; revisarEm: string }

const VAZIO: Form = { abordagem: 'racao', kcal: '', dieta: '', profissional: '', tipoProfissional: 'veterinario', orientacoes: '', inicio: hojeComoCampo(), revisarEm: '' }

function paraForm(d: Dieta): Form {
  return {
    abordagem: d.abordagem,
    kcal: d.kcal_dia ? String(d.kcal_dia) : '',
    dieta: d.dieta_terapeutica ?? '',
    profissional: d.profissional,
    tipoProfissional: d.tipo_profissional,
    orientacoes: d.orientacoes ?? '',
    inicio: dataParaExibicao(d.inicio),
    revisarEm: dataParaExibicao(d.revisar_em),
  }
}

/**
 * Dieta do pet definida pelo profissional: meta de calorias por dia, dieta
 * terapêutica e, na alimentação natural, o plano escrito por ele. O app
 * guarda e acompanha; não calcula meta nem sugere dieta.
 */
export default function TelaDieta() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [atual, setAtual] = useState<Dieta | null>(null)
  const [anteriores, setAnteriores] = useState<Dieta[]>([])
  const [form, setForm] = useState<Form>(VAZIO)
  const [pronto, setPronto] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const mudar = (parte: Partial<Form>) => setForm((f) => ({ ...f, ...parte }))

  const carregar = useCallback(async () => {
    if (!id) return
    try {
      const d = await carregarDietas(id)
      setAtual(d.atual)
      setAnteriores(d.anteriores)
      setForm(d.atual ? paraForm(d.atual) : VAZIO)
    } catch (e) {
      Alert.alert('Não deu para abrir', mensagemDeErro(textoDeErro(e)))
    } finally {
      setPronto(true)
    }
  }, [id])

  useFocusEffect(
    useCallback(() => {
      carregar()
    }, [carregar]),
  )

  async function salvar() {
    if (!pet) return
    const inicio = dataParaIso(form.inicio)
    if (!inicio) return Alert.alert('Confira a dieta', 'Informe a data de início (DD/MM/AAAA).')
    const revisar = form.revisarEm.trim() ? dataParaIso(form.revisarEm) : ''
    if (revisar === null) return Alert.alert('Confira a dieta', 'A data de revisão precisa estar no formato DD/MM/AAAA.')
    const r = validarDieta({ ...form, inicio, revisarEm: revisar })
    if (!r.ok) return Alert.alert('Confira a dieta', r.erro)
    setSalvando(true)
    try {
      await salvarDieta(pet.id, r.dieta, atual?.id)
      router.back()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  function encerrar() {
    if (!atual) return
    Alert.alert('Encerrar esta dieta?', 'Ela sai da Alimentação e fica no histórico. Faça isso quando o veterinário mudar ou suspender a dieta.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Encerrar',
        style: 'destructive',
        onPress: () => {
          encerrarDieta(atual.id).then(carregar, (e) => Alert.alert('Não deu para encerrar', mensagemDeErro(textoDeErro(e))))
        },
      },
    ])
  }

  const natural = form.abordagem !== 'racao'

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <HeroiOnda titulo={atual ? 'Dieta em vigor' : 'Dieta do veterinário'} subtitulo={pet?.nome} />
        {!pronto ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : (
          <View style={estilos.corpo}>
            <Text style={estilos.aviso}>
              Registre aqui o que o veterinário ou o nutricionista definiu. O PetLive não calcula meta nem sugere dieta: só guarda e acompanha.
            </Text>

            <Text style={estilos.secao}>Como o pet se alimenta</Text>
            <View style={estilos.pills} accessibilityRole="radiogroup">
              {ABORDAGENS.map((a) => (
                <Pressable key={a.valor} disabled={somenteLeitura} accessibilityRole="radio" accessibilityState={{ checked: form.abordagem === a.valor }} onPress={() => mudar({ abordagem: a.valor })} style={[estilos.pill, form.abordagem === a.valor && estilos.pillAtiva]}>
                  <Text style={[estilos.pillTexto, form.abordagem === a.valor && estilos.pillTextoAtivo]}>{a.rotulo}</Text>
                </Pressable>
              ))}
            </View>

            <Campo rotulo="Meta de calorias por dia (kcal, opcional)" placeholder="Ex.: 650" keyboardType="number-pad" value={form.kcal} onChangeText={(kcal) => mudar({ kcal })} maxLength={5} editable={!somenteLeitura} />
            <Campo rotulo="Dieta terapêutica (opcional)" placeholder="Ex.: Renal" value={form.dieta} onChangeText={(dieta) => mudar({ dieta })} maxLength={80} editable={!somenteLeitura} />
            {!somenteLeitura ? (
              <View style={estilos.pills}>
                {DIETAS_COMUNS.map((d) => (
                  <Pressable key={d} accessibilityRole="button" onPress={() => mudar({ dieta: d })} style={[estilos.sugestao, form.dieta === d && estilos.pillAtiva]}>
                    <Text style={[estilos.sugestaoTexto, form.dieta === d && estilos.pillTextoAtivo]}>{d}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            <Text style={estilos.secao}>Quem definiu</Text>
            <View style={estilos.pills} accessibilityRole="radiogroup">
              {TIPOS_PROFISSIONAL.map((t) => (
                <Pressable key={t.valor} disabled={somenteLeitura} accessibilityRole="radio" accessibilityState={{ checked: form.tipoProfissional === t.valor }} onPress={() => mudar({ tipoProfissional: t.valor })} style={[estilos.pill, form.tipoProfissional === t.valor && estilos.pillAtiva]}>
                  <Text style={[estilos.pillTexto, form.tipoProfissional === t.valor && estilos.pillTextoAtivo]}>{t.rotulo}</Text>
                </Pressable>
              ))}
            </View>
            <Campo rotulo="Nome do profissional" variante="amarelo" placeholder="Ex.: Dra. Ana Souza" value={form.profissional} onChangeText={(profissional) => mudar({ profissional })} maxLength={80} editable={!somenteLeitura} />
            <Campo
              rotulo={natural ? 'Plano do profissional' : 'Orientações (opcional)'}
              placeholder={natural ? 'Ingredientes, porções por refeição, preparo e o que evitar, como o profissional passou' : 'Ex.: dividir em 3 refeições, sem petiscos fora da dieta'}
              value={form.orientacoes}
              onChangeText={(orientacoes) => mudar({ orientacoes })}
              maxLength={2000}
              multiline
              editable={!somenteLeitura}
            />
            {natural ? (
              <Text style={estilos.sub}>
                Na alimentação natural, cadastre cada preparo em Alimentos (tipo Alimentação natural) com as calorias por 100 g que o profissional passou. Assim as refeições servidas entram na conta da meta.
              </Text>
            ) : null}
            <Campo rotulo="Início" mascara="data" placeholder="DD/MM/AAAA" value={form.inicio} onChangeText={(inicio) => mudar({ inicio })} maxLength={10} editable={!somenteLeitura} />
            <Campo rotulo="Revisar com o profissional em (opcional)" mascara="data" placeholder="DD/MM/AAAA" value={form.revisarEm} onChangeText={(revisarEm) => mudar({ revisarEm })} maxLength={10} editable={!somenteLeitura} />

            {somenteLeitura ? null : <BotaoPrimario titulo={atual ? 'Salvar' : 'Cadastrar dieta'} carregando={salvando} onPress={salvar} />}
            {atual && !somenteLeitura ? (
              <Pressable accessibilityRole="button" onPress={encerrar} hitSlop={8} style={estilos.link}>
                <Text style={estilos.apagarTexto}>Encerrar esta dieta</Text>
              </Pressable>
            ) : null}

            {anteriores.length ? (
              <View style={estilos.bloco}>
                <Text style={estilos.secao}>Dietas anteriores</Text>
                {anteriores.map((d, i) => (
                  <View key={d.id} style={[estilos.item, i > 0 && estilos.divisoria]}>
                    <Text style={estilos.itemTitulo}>
                      {[d.dieta_terapeutica, rotuloAbordagem(d.abordagem), d.kcal_dia ? `${d.kcal_dia} kcal/dia` : null].filter(Boolean).join(' · ')}
                    </Text>
                    <Text style={estilos.sub}>
                      {rotuloProfissional(d.tipo_profissional)}: {d.profissional} · de {dataParaExibicao(d.inicio)}
                      {d.encerrada_em ? ` até ${new Date(d.encerrada_em).toLocaleDateString('pt-BR')}` : ''}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingBottom: 48 },
  centro: { paddingVertical: 48, alignItems: 'center' },
  corpo: { paddingHorizontal: 20, gap: 12 },
  aviso: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 19, color: colors.text, backgroundColor: colors.primarySurface, borderRadius: 18, padding: 14 },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 16, backgroundColor: colors.white },
  pillAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  pillTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pillTextoAtivo: { color: colors.white },
  sugestao: { minHeight: 36, justifyContent: 'center', borderRadius: 999, paddingHorizontal: 12, backgroundColor: colors.disabled },
  sugestaoTexto: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.text },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  apagarTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.danger },
  bloco: { backgroundColor: colors.surface, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 18, gap: 4, marginTop: 8 },
  item: { paddingVertical: 10, gap: 2 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  itemTitulo: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
})
