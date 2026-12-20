import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { apagarComportamento, carregarComportamento, registrarComportamento, type RegistroComportamento } from '../../../src/comportamento/dados'
import {
  COMANDOS,
  COMPORTAMENTOS,
  ENRIQUECIMENTO,
  FELINO,
  RESULTADOS,
  SOCIALIZACAO,
  daEspecie,
  estadoDoComando,
  maisFrequentes,
  precisaDeAjuda,
  rotuloDe,
  type Resultado,
  type TipoRegistro,
} from '../../../src/comportamento/regras'
import { mensagemDeErro } from '../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../src/lib/erros'
import { usePets } from '../../../src/pets/PetsProvider'
import { useLimitesPlano } from '../../../src/premium/useLimitesPlano'
import { diaMes, isoLocal, somarDiasIso } from '../../../src/saude/diarioRegras'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'

type Aba = 'diario' | 'treino' | 'socializacao' | 'felino'
type Rascunho = { tipo: TipoRegistro; assunto: string; rotulo: string; resultado: Resultado | null; intensidade: number | null; gatilho: string; observacao: string }

const ESTADO_TEXTO = { nao_comecou: 'Não começou', aprendendo: 'Aprendendo', aprendido: 'Aprendido' } as const

/**
 * Comportamento (boards "Diário comportamental", "Adestramento",
 * "Socialização e enriquecimento ambiental" e "Comportamento felino").
 */
export default function TelaComportamento() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true
  const [aba, setAba] = useState<Aba>('diario')
  const [lista, setLista] = useState<RegistroComportamento[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [rascunho, setRascunho] = useState<Rascunho | null>(null)
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    if (!id) return
    try {
      setLista(await carregarComportamento(id, somarDiasIso(isoLocal(new Date()), -90)))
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

  if (!pet) return <View style={estilos.tela} />
  const especie = pet.especie
  const registros = lista ?? []
  const abas: { valor: Aba; rotulo: string }[] = [
    { valor: 'diario', rotulo: 'Diário' },
    { valor: 'treino', rotulo: 'Adestramento' },
    { valor: 'socializacao', rotulo: 'Socialização' },
    ...(especie === 'gato' ? [{ valor: 'felino' as const, rotulo: 'Jeito de gato' }] : []),
  ]
  const abrir = (tipo: TipoRegistro, assunto: string, rotulo: string) =>
    !somenteLeitura && setRascunho({ tipo, assunto, rotulo, resultado: tipo === 'comportamento' || tipo === 'enriquecimento' ? null : 'bom', intensidade: tipo === 'comportamento' ? 5 : null, gatilho: '', observacao: '' })

  async function salvar() {
    if (!rascunho || !pet) return
    if (rascunho.assunto.trim().length === 0) return Alert.alert('O que aconteceu?', 'Escreva o comportamento.')
    setSalvando(true)
    try {
      await registrarComportamento(pet.id, {
        dia: isoLocal(new Date()),
        tipo: rascunho.tipo,
        assunto: rascunho.assunto.trim().slice(0, 60),
        resultado: rascunho.resultado,
        intensidade: rascunho.intensidade,
        gatilho: rascunho.gatilho.trim().slice(0, 120) || null,
        observacao: rascunho.observacao.trim().slice(0, 500) || null,
      })
      setRascunho(null)
      await carregar()
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  function apagar(r: RegistroComportamento) {
    if (somenteLeitura) return
    Alert.alert('Apagar este registro?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: () => apagarComportamento(r.id).then(carregar, (e) => Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e)))) },
    ])
  }

  const rotuloAssunto = (r: RegistroComportamento) =>
    rotuloDe(r.tipo === 'treino' ? COMANDOS : r.tipo === 'socializacao' ? SOCIALIZACAO : r.tipo === 'enriquecimento' ? ENRIQUECIMENTO : COMPORTAMENTOS, r.assunto)

  const comportamentos = registros.filter((r) => r.tipo === 'comportamento')
  const frequentes = maisFrequentes(registros.filter((r) => r.dia >= somarDiasIso(isoLocal(new Date()), -30)))

  return (
    <View style={estilos.tela}>
      <HeroiOnda titulo="Comportamento" subtitulo={pet.nome} />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.abas}>
          {abas.map((a) => (
            <Pressable key={a.valor} accessibilityRole="tab" accessibilityState={{ selected: aba === a.valor }} onPress={() => setAba(a.valor)} style={[estilos.pill, aba === a.valor && estilos.pillAtiva]}>
              <Text style={[estilos.pillTexto, aba === a.valor && estilos.pillTextoAtivo]}>{a.rotulo}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {lista == null && !erro ? <ActivityIndicator color={colors.primaryDeep} /> : null}
        {erro ? <Text style={estilos.erro}>{erro}</Text> : null}

        {aba === 'diario' ? (
          <>
            {precisaDeAjuda(comportamentos) ? (
              <Text style={estilos.alerta}>Agressividade ou episódios muito intensos pedem ajuda: fale com o veterinário ou um profissional de comportamento.</Text>
            ) : null}
            {frequentes.length ? (
              <View style={estilos.bloco}>
                <Text style={estilos.secao}>Últimos 30 dias</Text>
                {frequentes.map((f) => (
                  <Text key={f.assunto} style={estilos.texto}>
                    {rotuloDe(COMPORTAMENTOS, f.assunto)}: {f.vezes} {f.vezes === 1 ? 'vez' : 'vezes'}
                    {f.intensidadeMedia != null ? ` · intensidade média ${f.intensidadeMedia}` : ''}
                  </Text>
                ))}
              </View>
            ) : null}
            {somenteLeitura ? null : (
              <View style={estilos.bloco}>
                <Text style={estilos.secao}>O que aconteceu?</Text>
                <View style={estilos.pills}>
                  {daEspecie(COMPORTAMENTOS, especie).map((c) => (
                    <Pressable key={c.valor} accessibilityRole="button" onPress={() => abrir('comportamento', c.valor, c.rotulo)} style={estilos.sugestao}>
                      <Text style={estilos.sugestaoTexto}>{c.rotulo}</Text>
                    </Pressable>
                  ))}
                  <Pressable accessibilityRole="button" onPress={() => abrir('comportamento', '', 'Outro comportamento')} style={estilos.sugestao}>
                    <Text style={estilos.sugestaoTexto}>Outro</Text>
                  </Pressable>
                </View>
              </View>
            )}
            <Historico lista={comportamentos} rotulo={rotuloAssunto} apagar={apagar} />
          </>
        ) : null}

        {aba === 'treino' ? (
          <>
            <Text style={estilos.intro}>Sessões curtas (3 a 5 minutos), sempre com recompensa e sem bronca. Marque cada treino: com 3 treinos bons seguidos, o comando conta como aprendido.</Text>
            {daEspecie(COMANDOS, especie).map((c) => {
              const e = estadoDoComando(registros, c.valor)
              return (
                <View key={c.valor} style={estilos.bloco}>
                  <View style={estilos.linha}>
                    <Text style={[estilos.secao, estilos.flex]}>{c.rotulo}</Text>
                    <Text style={[estilos.estado, e.estado === 'aprendido' && estilos.estadoOk]}>{ESTADO_TEXTO[e.estado]}</Text>
                  </View>
                  <Text style={estilos.texto}>{c.dica}</Text>
                  {e.treinos ? <Text style={estilos.sub}>{e.treinos} {e.treinos === 1 ? 'treino' : 'treinos'} registrados</Text> : null}
                  {somenteLeitura ? null : (
                    <Pressable accessibilityRole="button" onPress={() => abrir('treino', c.valor, c.rotulo)} hitSlop={6}>
                      <Text style={estilos.acao}>Registrar treino de hoje</Text>
                    </Pressable>
                  )}
                </View>
              )
            })}
          </>
        ) : null}

        {aba === 'socializacao' ? (
          <>
            <Text style={estilos.intro}>Experiências novas em pequenas doses, sempre associadas a algo bom. Se ele mostrar medo, afaste-se e tente outro dia de mais longe.</Text>
            <View style={estilos.bloco}>
              <Text style={estilos.secao}>Socialização</Text>
              {daEspecie(SOCIALIZACAO, especie).map((s, i) => {
                const vezes = registros.filter((r) => r.tipo === 'socializacao' && r.assunto === s.valor).length
                return (
                  <Pressable key={s.valor} disabled={somenteLeitura} accessibilityRole="button" onPress={() => abrir('socializacao', s.valor, s.rotulo)} style={[estilos.item, i > 0 && estilos.divisoria]}>
                    <Text style={[estilos.texto, estilos.flex]}>{s.rotulo}</Text>
                    <Text style={estilos.sub}>{vezes ? `${vezes}x` : 'Registrar'}</Text>
                  </Pressable>
                )
              })}
            </View>
            <View style={estilos.bloco}>
              <Text style={estilos.secao}>Enriquecimento</Text>
              {daEspecie(ENRIQUECIMENTO, especie).map((s, i) => {
                const vezes = registros.filter((r) => r.tipo === 'enriquecimento' && r.assunto === s.valor).length
                return (
                  <Pressable key={s.valor} disabled={somenteLeitura} accessibilityRole="button" onPress={() => abrir('enriquecimento', s.valor, s.rotulo)} style={[estilos.item, i > 0 && estilos.divisoria]}>
                    <Text style={[estilos.texto, estilos.flex]}>{s.rotulo}</Text>
                    <Text style={estilos.sub}>{vezes ? `${vezes}x` : 'Fiz hoje'}</Text>
                  </Pressable>
                )
              })}
            </View>
          </>
        ) : null}

        {aba === 'felino' ? (
          <View style={estilos.bloco}>
            {FELINO.map((f, i) => (
              <View key={f.titulo} style={[estilos.dica, i > 0 && estilos.divisoria]}>
                <Text style={[estilos.secao, f.atencao && { color: colors.warningText }]}>{f.titulo}</Text>
                <Text style={estilos.texto}>{f.texto}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={estilos.aviso}>O registro ajuda a conversar com o veterinário ou o adestrador. Não substitui a avaliação de um profissional.</Text>
      </ScrollView>

      <Modal visible={rascunho != null} transparent animationType="fade" onRequestClose={() => setRascunho(null)}>
        <KeyboardAvoidingView style={estilos.fundoModal} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {rascunho ? (
            <View style={estilos.folha}>
              <Text style={estilos.folhaTitulo}>{rascunho.rotulo}</Text>
              {rascunho.tipo === 'comportamento' && rascunho.rotulo === 'Outro comportamento' ? (
                <TextInput value={rascunho.assunto} onChangeText={(assunto) => setRascunho({ ...rascunho, assunto })} placeholder="O que ele fez?" placeholderTextColor={colors.textMuted} maxLength={60} style={estilos.entrada} accessibilityLabel="Comportamento" />
              ) : null}
              {rascunho.tipo === 'comportamento' ? (
                <>
                  <Text style={estilos.sub}>Intensidade: {rascunho.intensidade}</Text>
                  <View style={estilos.escala}>
                    {Array.from({ length: 11 }, (_, n) => (
                      <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: rascunho.intensidade === n }} onPress={() => setRascunho({ ...rascunho, intensidade: n })} style={[estilos.ponto, rascunho.intensidade === n && estilos.pillAtiva]}>
                        <Text style={[estilos.pontoTexto, rascunho.intensidade === n && estilos.pillTextoAtivo]}>{n}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput value={rascunho.gatilho} onChangeText={(gatilho) => setRascunho({ ...rascunho, gatilho })} placeholder="O que aconteceu antes? (opcional)" placeholderTextColor={colors.textMuted} maxLength={120} style={estilos.entrada} accessibilityLabel="Gatilho" />
                </>
              ) : rascunho.tipo !== 'enriquecimento' ? (
                <View style={estilos.pills}>
                  {RESULTADOS.map((r) => (
                    <Pressable key={r.valor} accessibilityRole="radio" accessibilityState={{ checked: rascunho.resultado === r.valor }} onPress={() => setRascunho({ ...rascunho, resultado: r.valor })} style={[estilos.pill, rascunho.resultado === r.valor && estilos.pillAtiva]}>
                      <Text style={[estilos.pillTexto, rascunho.resultado === r.valor && estilos.pillTextoAtivo]}>{r.rotulo}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              <TextInput value={rascunho.observacao} onChangeText={(observacao) => setRascunho({ ...rascunho, observacao })} placeholder="Observação (opcional)" placeholderTextColor={colors.textMuted} maxLength={500} style={estilos.entrada} accessibilityLabel="Observação" />
              <BotaoPrimario titulo="Registrar" carregando={salvando} onPress={salvar} />
              <Pressable accessibilityRole="button" onPress={() => setRascunho(null)} hitSlop={8}>
                <Text style={estilos.cancelar}>Cancelar</Text>
              </Pressable>
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </Modal>
    </View>
  )
}

function Historico({ lista, rotulo, apagar }: { lista: RegistroComportamento[]; rotulo: (r: RegistroComportamento) => string; apagar: (r: RegistroComportamento) => void }) {
  if (lista.length === 0) return <Text style={estilos.vazio}>Nenhum registro ainda. Anotar o que acontece ajuda a ver padrões e gatilhos.</Text>
  return (
    <View style={estilos.bloco}>
      <Text style={estilos.secao}>Histórico</Text>
      {lista.slice(0, 40).map((r, i) => (
        <Pressable key={r.id} onLongPress={() => apagar(r)} accessibilityHint="Toque e segure para apagar" style={[estilos.historico, i > 0 && estilos.divisoria]}>
          <Text style={estilos.itemTitulo}>
            {diaMes(r.dia)} · {rotulo(r)}
            {r.intensidade != null ? ` · ${r.intensidade}/10` : ''}
          </Text>
          {r.gatilho ? <Text style={estilos.sub}>Antes: {r.gatilho}</Text> : null}
          {r.observacao ? <Text style={estilos.sub}>{r.observacao}</Text> : null}
        </Pressable>
      ))}
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 24, paddingBottom: 40, gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  abas: { gap: 8, paddingRight: 24 },
  intro: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.text },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger },
  alerta: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 19, color: colors.danger, backgroundColor: colors.dangerSurface, borderRadius: 18, padding: 14 },
  bloco: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 8 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  secao: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  texto: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.text },
  sub: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 17, color: colors.textMuted },
  acao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  estado: { fontFamily: fontFamily.semiBold, fontSize: 12, color: colors.textMuted },
  estadoOk: { color: colors.successText },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 40, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 14, backgroundColor: colors.white },
  pillAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  pillTexto: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.black },
  pillTextoAtivo: { color: colors.white },
  sugestao: { minHeight: 38, justifyContent: 'center', borderRadius: 999, paddingHorizontal: 12, backgroundColor: colors.background },
  sugestaoTexto: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.black },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 6 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  dica: { paddingVertical: 10, gap: 4 },
  historico: { paddingVertical: 8, gap: 2 },
  itemTitulo: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  vazio: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted, backgroundColor: colors.surface, borderRadius: 20, padding: 16 },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted },
  fundoModal: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  folha: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 36, gap: 12 },
  folhaTitulo: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
  entrada: { minHeight: 52, borderRadius: 20, paddingHorizontal: 16, backgroundColor: colors.background, fontFamily: fontFamily.medium, fontSize: 15, color: colors.black },
  escala: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ponto: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white },
  pontoTexto: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.black },
  cancelar: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
})
