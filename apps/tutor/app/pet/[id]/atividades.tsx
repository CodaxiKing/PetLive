import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { Campo } from '../../../src/components/Campo'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { condicoesAtivas } from '../../../src/academy/dados'
import { apagarAtividade, apagarMeta, carregarAtividades, registrarAtividade, salvarMeta, type Atividade } from '../../../src/fitness/dados'
import { INTENSIDADES, atividadesDaEspecie, limitacoesDoPet, minutosPorDia, resumoDoDia, rotuloAtividade, validarMeta, type Intensidade, type Meta, type TipoAtividade } from '../../../src/fitness/regras'
import { mensagemDeErro } from '../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../src/lib/erros'
import { usePets } from '../../../src/pets/PetsProvider'
import { useLimitesPlano } from '../../../src/premium/useLimitesPlano'
import { diaMes, diasDoPeriodo, isoLocal, somarDiasIso } from '../../../src/saude/diarioRegras'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'

function Pills<T extends string>({ opcoes, valor, mudar }: { opcoes: readonly { valor: T; rotulo: string }[]; valor: T; mudar: (v: T) => void }) {
  return (
    <View style={estilos.pills} accessibilityRole="radiogroup">
      {opcoes.map((o) => (
        <Pressable key={o.valor} accessibilityRole="radio" accessibilityState={{ checked: valor === o.valor }} onPress={() => mudar(o.valor)} style={[estilos.pill, valor === o.valor && estilos.pillAtiva]}>
          <Text style={[estilos.pillTexto, valor === o.valor && estilos.pillTextoAtivo]}>{o.rotulo}</Text>
        </Pressable>
      ))}
    </View>
  )
}

/**
 * Atividades do dia e meta (boards "Fitness: exercícios além do passeio e
 * metas que respeitam limitações clínicas" e "Rotina: brincadeiras e
 * atividades do dia").
 */
export default function TelaAtividades() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true
  const hoje = isoLocal(new Date())

  const [dados, setDados] = useState<{ atividades: Atividade[]; meta: Meta | null } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [condicoes, setCondicoes] = useState<string[]>([])
  const [tipo, setTipo] = useState<TipoAtividade>(pet?.especie === 'gato' ? 'brincadeira' : 'passeio')
  const [minutos, setMinutos] = useState('')
  const [intensidade, setIntensidade] = useState<Intensidade>('moderada')
  const [salvando, setSalvando] = useState(false)
  const [editandoMeta, setEditandoMeta] = useState(false)
  const [metaForm, setMetaForm] = useState({ minutos: '', intensidade: 'intensa' as Intensidade, limitacoes: '', definidaPor: '' })

  const carregar = useCallback(async () => {
    if (!id) return
    try {
      setDados(await carregarAtividades(id, somarDiasIso(isoLocal(new Date()), -13)))
      setErro(null)
    } catch (e) {
      setErro(mensagemDeErro(textoDeErro(e)))
    }
  }, [id])

  useFocusEffect(
    useCallback(() => {
      carregar()
    }, [carregar]),
  )
  useEffect(() => {
    if (id) condicoesAtivas(id).then(setCondicoes)
  }, [id])

  if (!pet) return <View style={estilos.tela} />
  const limitantes = limitacoesDoPet(condicoes)
  const resumo = dados ? resumoDoDia(dados.atividades, hoje, dados.meta) : null
  const dias = diasDoPeriodo(hoje, 7)
  const semana = dados ? minutosPorDia(dados.atividades, dias) : []
  const maior = Math.max(dados?.meta?.minutos_dia ?? 0, ...semana, 1)

  async function registrar() {
    if (!pet) return
    const n = Number(minutos.trim())
    if (!Number.isInteger(n) || n < 1 || n > 600) return Alert.alert('Quanto tempo?', 'Digite os minutos, de 1 a 600.')
    setSalvando(true)
    try {
      await registrarAtividade(pet.id, { dia: hoje, tipo, minutos: n, intensidade, observacao: null })
      setMinutos('')
      await carregar()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  function abrirMeta() {
    const m = dados?.meta
    setMetaForm({
      minutos: m ? String(m.minutos_dia) : '',
      intensidade: m?.intensidade_max ?? (limitantes.length ? 'leve' : 'intensa'),
      limitacoes: m?.limitacoes ?? '',
      definidaPor: m?.definida_por ?? '',
    })
    setEditandoMeta(true)
  }

  async function guardarMeta() {
    if (!pet) return
    const r = validarMeta(metaForm.minutos, metaForm.intensidade, metaForm.limitacoes, metaForm.definidaPor)
    if (!r.ok) return Alert.alert('Confira a meta', r.erro)
    try {
      await salvarMeta(pet.id, r.meta)
      setEditandoMeta(false)
      await carregar()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    }
  }

  function apagar(a: Atividade) {
    if (somenteLeitura) return
    Alert.alert(`Apagar ${rotuloAtividade(a.tipo).toLocaleLowerCase('pt-BR')}?`, `${a.minutos} min`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: () => apagarAtividade(a.id).then(carregar, (e) => Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e)))) },
    ])
  }

  const deHoje = dados?.atividades.filter((a) => a.dia === hoje) ?? []

  return (
    <View style={estilos.tela}>
      <HeroiOnda titulo="Atividades" subtitulo={pet.nome} />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {limitantes.length ? (
          <Text style={estilos.alerta}>
            {pet.nome} tem {limitantes.join(', ')} em acompanhamento. Combine a meta e o tipo de exercício com o veterinário e prefira atividades leves até ele liberar.
          </Text>
        ) : null}
        {dados == null && !erro ? <ActivityIndicator color={colors.primaryDeep} /> : null}
        {erro ? <Text style={estilos.erro}>{erro}</Text> : null}

        {dados && resumo ? (
          <View style={estilos.bloco}>
            <View style={estilos.linha}>
              <View style={estilos.flex}>
                <Text style={estilos.secao}>Hoje: {resumo.minutos} min</Text>
                <Text style={estilos.sub}>
                  {dados.meta ? `Meta de ${dados.meta.minutos_dia} min por dia, até intensidade ${dados.meta.intensidade_max}` : 'Sem meta definida'}
                  {dados.meta?.definida_por ? ` · por ${dados.meta.definida_por}` : ''}
                </Text>
              </View>
              {somenteLeitura ? null : (
                <Pressable accessibilityRole="button" onPress={abrirMeta} hitSlop={8}>
                  <Text style={estilos.acao}>{dados.meta ? 'Editar meta' : 'Definir meta'}</Text>
                </Pressable>
              )}
            </View>
            {resumo.porcentagem != null ? (
              <View style={estilos.barra}>
                <View style={[estilos.barraCheia, { width: `${Math.min(100, resumo.porcentagem)}%` }]} />
              </View>
            ) : null}
            {dados.meta?.limitacoes ? <Text style={estilos.texto}>Limitações: {dados.meta.limitacoes}</Text> : null}
            {resumo.acimaDaIntensidade ? <Text style={estilos.atencao}>Hoje teve atividade mais intensa do que a meta permite.</Text> : null}
            <View style={estilos.grafico} accessibilityLabel={`Últimos 7 dias: ${semana.join(', ')} minutos`}>
              {semana.map((m, i) => (
                <View key={dias[i]} style={estilos.coluna}>
                  <View style={[estilos.coluna_barra, { height: Math.max(2, Math.round((m / maior) * 64)) }, dias[i] === hoje && estilos.colunaHoje]} />
                  <Text style={estilos.colunaDia}>{diaMes(dias[i])}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {editandoMeta ? (
          <View style={estilos.bloco}>
            <Text style={estilos.secao}>Meta de atividade</Text>
            <Campo rotulo="Minutos por dia" keyboardType="number-pad" value={metaForm.minutos} onChangeText={(m) => setMetaForm((f) => ({ ...f, minutos: m }))} maxLength={3} placeholder="Ex.: 40" />
            <Text style={estilos.sub}>Intensidade máxima</Text>
            <Pills opcoes={INTENSIDADES} valor={metaForm.intensidade} mudar={(v) => setMetaForm((f) => ({ ...f, intensidade: v }))} />
            <Campo rotulo="Limitações (opcional)" placeholder="Ex.: sem saltos e escadas" value={metaForm.limitacoes} onChangeText={(t) => setMetaForm((f) => ({ ...f, limitacoes: t }))} maxLength={300} multiline />
            <Campo rotulo="Quem definiu (opcional)" placeholder="Ex.: Dra. Ana" value={metaForm.definidaPor} onChangeText={(t) => setMetaForm((f) => ({ ...f, definidaPor: t }))} maxLength={80} />
            <BotaoPrimario titulo="Salvar meta" onPress={guardarMeta} />
            <View style={estilos.linhaAcoes}>
              <Pressable accessibilityRole="button" onPress={() => setEditandoMeta(false)} hitSlop={8}>
                <Text style={estilos.cancelar}>Cancelar</Text>
              </Pressable>
              {dados?.meta ? (
                <Pressable accessibilityRole="button" onPress={() => apagarMeta(pet.id).then(() => { setEditandoMeta(false); carregar() }, (e) => Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e))))} hitSlop={8}>
                  <Text style={estilos.apagar}>Tirar a meta</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}

        {somenteLeitura ? null : (
          <View style={estilos.bloco}>
            <Text style={estilos.secao}>Registrar atividade</Text>
            <Pills opcoes={atividadesDaEspecie(pet.especie)} valor={tipo} mudar={setTipo} />
            <Campo rotulo="Minutos" keyboardType="number-pad" value={minutos} onChangeText={setMinutos} maxLength={3} placeholder="Ex.: 20" />
            <Pills opcoes={INTENSIDADES} valor={intensidade} mudar={setIntensidade} />
            <BotaoPrimario titulo="Registrar" carregando={salvando} onPress={registrar} />
          </View>
        )}

        {deHoje.length ? (
          <View style={estilos.bloco}>
            <Text style={estilos.secao}>Feitas hoje</Text>
            {deHoje.map((a, i) => (
              <Pressable key={a.id} onLongPress={() => apagar(a)} accessibilityHint="Toque e segure para apagar" style={[estilos.item, i > 0 && estilos.divisoria]}>
                <Text style={estilos.itemTitulo}>{rotuloAtividade(a.tipo)}</Text>
                <Text style={estilos.sub}>
                  {a.minutos} min · {a.intensidade}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <Text style={estilos.aviso}>Pare a atividade se ele ficar ofegante demais, mancar ou parecer com dor, e fale com o veterinário.</Text>
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 24, paddingBottom: 40, gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  alerta: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 19, color: colors.warningText, backgroundColor: colors.warningSurface, borderRadius: 18, padding: 14 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger },
  bloco: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 10 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  linhaAcoes: { flexDirection: 'row', justifyContent: 'space-between' },
  secao: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  texto: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19, color: colors.text },
  atencao: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.warningText },
  acao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  barra: { height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' },
  barraCheia: { height: 8, borderRadius: 4, backgroundColor: colors.primaryDeep },
  grafico: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 90, marginTop: 4 },
  coluna: { alignItems: 'center', gap: 4, flex: 1 },
  coluna_barra: { width: 18, borderRadius: 6, backgroundColor: colors.border },
  colunaHoje: { backgroundColor: colors.primaryDeep },
  colunaDia: { fontFamily: fontFamily.medium, fontSize: 10, color: colors.textMuted },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 40, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 14, backgroundColor: colors.white },
  pillAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  pillTexto: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.black },
  pillTextoAtivo: { color: colors.white },
  item: { paddingVertical: 8 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  itemTitulo: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  cancelar: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted },
  apagar: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.danger },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted },
})
