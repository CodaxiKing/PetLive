import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../../src/auth/AuthProvider'
import { Tocavel } from '../../../../src/components/Animacoes'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { Icone } from '../../../../src/components/Icone'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { escolherFoto, type AtivoFoto } from '../../../../src/pets/CampoFoto'
import { usePets } from '../../../../src/pets/PetsProvider'
import { motivoSomenteLeitura } from '../../../../src/premium/limites'
import { useLimitesPlano } from '../../../../src/premium/useLimitesPlano'
import { registrarMomentoPositivo } from '../../../../src/avaliacao/avaliacao'
import { adiarLembreteDiario } from '../../../../src/saude/diarioLembrete'
import { apagarDia, carregarDia, enviarFotoDiario, removerFotoDiario, salvarDia, urlFotoDiario } from '../../../../src/saude/diario'
import {
  AVISO_DIARIO,
  DIARIO_VAZIO,
  INDICADORES,
  LIMITE_OBSERVACAO,
  LIMITE_SINTOMA,
  LIMITE_SINTOMAS,
  SINTOMAS_SUGERIDOS,
  dadosDoRegistro,
  diaMes,
  diarioVazio,
  DESENCADEADORES,
  horasParaNumero,
  isoLocal,
  limparSintomas,
  tomCoceira,
  vezesParaNumero,
  type ChaveOpcoes,
  type DadosDiario,
  type RegistroDiario,
} from '../../../../src/saude/diarioRegras'
import { COR_TOM } from '../../../../src/saude/GraficoDiario'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

/** Pílula de escolha: tocar de novo desmarca (todo item do diário é opcional). */
function Pilula({ rotulo, marcada, onPress }: { rotulo: string; marcada: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: marcada }}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [estilos.pilula, marcada && estilos.pilulaMarcada, pressed && { opacity: 0.75 }]}
    >
      <Text style={[estilos.pilulaTexto, marcada && estilos.pilulaTextoMarcado]}>{rotulo}</Text>
    </Pressable>
  )
}

/** Coceira de 0 a 10: toque na barra escolhe a nota; "Limpar" volta a não registrar. */
function Coceira({ valor, onMudar }: { valor: number | null; onMudar: (v: number | null) => void }) {
  const [largura, setLargura] = useState(1)
  const nota = valor ?? 0
  const limitar = (n: number) => Math.max(0, Math.min(10, n))
  return (
    <View style={estilos.card}>
      <View style={estilos.cardTopo}>
        <Text style={estilos.cardRotulo}>Coceira</Text>
        {valor == null ? (
          <Text style={estilos.cardAjuda}>Toque na barra</Text>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="Limpar a nota de coceira" hitSlop={10} onPress={() => onMudar(null)}>
            <Text style={estilos.limpar}>{valor}/10 · Limpar</Text>
          </Pressable>
        )}
      </View>
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel="Coceira, de 0 a 10"
        accessibilityValue={valor == null ? { text: 'sem nota' } : { min: 0, max: 10, now: valor }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onMudar(limitar(nota + (e.nativeEvent.actionName === 'increment' ? 1 : -1)))}
        onLayout={(e) => setLargura(e.nativeEvent.layout.width || 1)}
        onPress={(e) => onMudar(limitar(Math.round((e.nativeEvent.locationX / largura) * 10)))}
        hitSlop={{ top: 12, bottom: 12 }}
        style={estilos.trilho}
      >
        {valor == null ? null : (
          <View style={[estilos.preenchido, { width: `${Math.max(valor, 0.4) * 10}%`, backgroundColor: COR_TOM[tomCoceira(valor)] }]} />
        )}
      </Pressable>
      <View style={estilos.pontas}>
        <Text style={estilos.cardAjuda}>0 · não coçou</Text>
        <Text style={estilos.cardAjuda}>10 · não para de coçar</Text>
      </View>
    </View>
  )
}

/**
 * Registro rápido do dia no diário de saúde: humor, apetite, energia, água,
 * sono, fezes, urina, coceira, mobilidade, sintomas, anotação e foto. Tudo é
 * opcional; salva o que foi marcado. Abre no dia de hoje ou no dia passado
 * em `data` (para corrigir um registro anterior).
 */
export default function TelaRegistroDiario() {
  const { id, data: dataParam } = useLocalSearchParams<{ id: string; data?: string }>()
  const { user } = useAuth()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const hoje = isoLocal(new Date())
  const data = dataParam && /^\d{4}-\d{2}-\d{2}$/.test(dataParam) && dataParam <= hoje ? dataParam : hoje
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [dados, setDados] = useState<DadosDiario>(DIARIO_VAZIO)
  const [existente, setExistente] = useState<RegistroDiario | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [sonoHoras, setSonoHoras] = useState('')
  const [fezesVezes, setFezesVezes] = useState('')
  const [temperatura, setTemperatura] = useState('')
  const [umidade, setUmidade] = useState('')
  const [novoSintoma, setNovoSintoma] = useState('')
  // Foto: a nova (ainda só no aparelho) ou o endereço assinado da que já está salva.
  const [fotoNova, setFotoNova] = useState<AtivoFoto | null>(null)
  const [fotoUrl, setFotoUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    let vivo = true
    carregarDia(id, data).then(
      (registro) => {
        if (!vivo) return
        if (registro) {
          setExistente(registro)
          setDados(dadosDoRegistro(registro))
          setSonoHoras(registro.sono_horas == null ? '' : String(registro.sono_horas).replace('.', ','))
          setFezesVezes(registro.fezes_vezes == null ? '' : String(registro.fezes_vezes))
          setTemperatura(registro.temperatura == null ? '' : String(registro.temperatura).replace('.', ','))
          setUmidade(registro.umidade == null ? '' : String(registro.umidade))
          if (registro.foto_path) urlFotoDiario(registro.foto_path).then((url) => vivo && setFotoUrl(url), () => undefined)
        }
        setCarregando(false)
      },
      (e) => {
        if (!vivo) return
        setCarregando(false)
        Alert.alert('Não deu para carregar o dia', mensagemDeErro(textoDeErro(e)))
      },
    )
    return () => {
      vivo = false
    }
  }, [id, data])

  if (!pet) return <View style={estilos.tela} />

  const mudar = (parte: Partial<DadosDiario>) => setDados((d) => ({ ...d, ...parte }))
  const alternar = (chave: ChaveOpcoes, valor: string) => mudar({ [chave]: dados[chave] === valor ? null : valor } as Partial<DadosDiario>)
  const temSintoma = (s: string) => dados.sintomas.some((x) => x.toLocaleLowerCase('pt-BR') === s.toLocaleLowerCase('pt-BR'))
  const alternarSintoma = (s: string) =>
    mudar({ sintomas: temSintoma(s) ? dados.sintomas.filter((x) => x.toLocaleLowerCase('pt-BR') !== s.toLocaleLowerCase('pt-BR')) : limparSintomas([...dados.sintomas, s]) })
  const sintomasProprios = dados.sintomas.filter((s) => !SINTOMAS_SUGERIDOS.some((x) => x.toLocaleLowerCase('pt-BR') === s.toLocaleLowerCase('pt-BR')))
  const temFoto = Boolean(fotoNova || dados.foto_path)

  function adicionarSintoma() {
    const texto = novoSintoma.trim()
    if (!texto) return
    if (dados.sintomas.length >= LIMITE_SINTOMAS) {
      Alert.alert('Limite de sintomas', `Dá para registrar até ${LIMITE_SINTOMAS} sintomas por dia. Use a anotação para o resto.`)
      return
    }
    mudar({ sintomas: limparSintomas([...dados.sintomas, texto]) })
    setNovoSintoma('')
  }

  function pedirFoto() {
    const escolher = (origem: 'galeria' | 'camera') => () => {
      escolherFoto(origem, false).then((f) => f && setFotoNova(f), () => undefined)
    }
    Alert.alert('Foto do dia', 'Uma foto ajuda a comparar a evolução depois.', [
      { text: 'Galeria', onPress: escolher('galeria') },
      { text: 'Câmera', onPress: escolher('camera') },
      { text: 'Cancelar', style: 'cancel' },
    ])
  }

  function tirarFoto() {
    setFotoNova(null)
    setFotoUrl(null)
    mudar({ foto_path: null })
  }

  async function salvar() {
    if (!pet || !user) return
    const horas = horasParaNumero(sonoHoras)
    if (horas === undefined) return Alert.alert('Horas de sono', 'Digite um número de 0 a 24, como 8 ou 7,5.')
    const vezes = vezesParaNumero(fezesVezes)
    if (vezes === undefined) return Alert.alert('Quantas vezes', 'Digite um número inteiro de 0 a 20.')
    const temp = temperatura.trim() ? Number(temperatura.trim().replace(',', '.')) : null
    if (temp !== null && !(Number.isFinite(temp) && temp >= -20 && temp <= 55)) return Alert.alert('Temperatura', 'Digite a temperatura em °C, de -20 a 55.')
    const umid = umidade.trim() ? Number(umidade.trim()) : null
    if (umid !== null && !(Number.isInteger(umid) && umid >= 0 && umid <= 100)) return Alert.alert('Umidade', 'Digite a umidade em %, de 0 a 100.')
    const pronto: DadosDiario = { ...dados, sono_horas: horas, fezes_vezes: vezes, temperatura: temp == null ? null : Math.round(temp * 10) / 10, umidade: umid }
    if (diarioVazio(pronto) && !fotoNova) return Alert.alert('Nada para salvar', 'Marque pelo menos um item do dia.')

    setSalvando(true)
    let enviada: string | null = null
    try {
      if (fotoNova) {
        enviada = await enviarFotoDiario(user.id, pet.id, fotoNova.uri, fotoNova.mimeType)
        pronto.foto_path = enviada
      }
      await salvarDia(pet.id, data, pronto)
      // Com o dia de hoje registrado, o lembrete diário passa para amanhã.
      if (data === hoje) await adiarLembreteDiario(pet.id)
      // A foto antiga só sai depois que o registro novo está gravado.
      if (existente?.foto_path && existente.foto_path !== pronto.foto_path) await removerFotoDiario(existente.foto_path)
      registrarMomentoPositivo()
      router.back()
    } catch (e) {
      // O registro não foi gravado: a foto recém-enviada não fica solta no storage.
      if (enviada) await removerFotoDiario(enviada)
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  function confirmarApagar() {
    if (!existente) return
    Alert.alert('Apagar o registro deste dia?', 'Os itens marcados, a anotação e a foto deste dia serão apagados. Não dá para desfazer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          try {
            await apagarDia(existente)
            router.back()
          } catch (e) {
            Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e)))
          }
        },
      },
    ])
  }

  const titulo = data === hoje ? 'Como foi hoje?' : `Registro de ${diaMes(data)}`

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda icone="diario" subtitulo={pet.nome} titulo={titulo} />
      {carregando ? (
        <View style={estilos.centro}>
          <ActivityIndicator color={colors.primaryDeep} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={estilos.intro}>Marque só o que você observou. Tudo é opcional.</Text>

          {INDICADORES.map((indicador) => (
            <View key={indicador.chave} style={estilos.card}>
              <View style={estilos.cardTopo}>
                <Text style={estilos.cardRotulo}>{indicador.rotulo}</Text>
                <Text style={estilos.cardAjuda}>{indicador.pergunta}</Text>
              </View>
              <View style={estilos.pilulas}>
                {indicador.opcoes.map((o) => (
                  <Pilula key={o.valor} rotulo={o.rotulo} marcada={dados[indicador.chave] === o.valor} onPress={() => alternar(indicador.chave, o.valor)} />
                ))}
              </View>
              {indicador.chave === 'sono' ? (
                <TextInput
                  value={sonoHoras}
                  onChangeText={setSonoHoras}
                  placeholder="Horas de sono (opcional), ex.: 12"
                  placeholderTextColor={colors.textMuted}
                  accessibilityLabel="Horas de sono"
                  keyboardType="decimal-pad"
                  maxLength={4}
                  style={estilos.campo}
                />
              ) : null}
              {indicador.chave === 'fezes' ? (
                <TextInput
                  value={fezesVezes}
                  onChangeText={setFezesVezes}
                  placeholder="Quantas vezes fez cocô (opcional)"
                  placeholderTextColor={colors.textMuted}
                  accessibilityLabel="Quantas vezes fez cocô"
                  keyboardType="number-pad"
                  maxLength={2}
                  style={estilos.campo}
                />
              ) : null}
            </View>
          ))}

          <Coceira valor={dados.coceira} onMudar={(coceira) => mudar({ coceira })} />

          <View style={estilos.card}>
            <View style={estilos.cardTopo}>
              <Text style={estilos.cardRotulo}>Sintomas</Text>
              <Text style={estilos.cardAjuda}>Notou algo diferente?</Text>
            </View>
            <View style={estilos.pilulas}>
              {SINTOMAS_SUGERIDOS.map((s) => (
                <Pilula key={s} rotulo={s} marcada={temSintoma(s)} onPress={() => alternarSintoma(s)} />
              ))}
              {sintomasProprios.map((s) => (
                <Pilula key={s} rotulo={`${s} ×`} marcada onPress={() => alternarSintoma(s)} />
              ))}
            </View>
            <View style={estilos.linhaSintoma}>
              <TextInput
                value={novoSintoma}
                onChangeText={setNovoSintoma}
                onSubmitEditing={adicionarSintoma}
                placeholder="Outro sintoma"
                placeholderTextColor={colors.textMuted}
                accessibilityLabel="Outro sintoma"
                returnKeyType="done"
                maxLength={LIMITE_SINTOMA}
                style={[estilos.campo, estilos.flex]}
              />
              <Tocavel accessibilityRole="button" accessibilityLabel="Adicionar sintoma" onPress={adicionarSintoma} style={estilos.adicionar}>
                <Icone nome="cruz" size={18} cor={colors.white} espessura={2.4} />
              </Tocavel>
            </View>
          </View>

          <View style={estilos.card}>
            <View style={estilos.cardTopo}>
              <Text style={estilos.cardRotulo}>Ambiente</Text>
              <Text style={estilos.cardAjuda}>Ajuda a achar o que piora crises</Text>
            </View>
            <View style={estilos.linhaSintoma}>
              <TextInput value={temperatura} onChangeText={setTemperatura} placeholder="Temperatura °C" placeholderTextColor={colors.textMuted} accessibilityLabel="Temperatura em graus" keyboardType="numbers-and-punctuation" maxLength={5} style={[estilos.campo, estilos.flex]} />
              <TextInput value={umidade} onChangeText={setUmidade} placeholder="Umidade %" placeholderTextColor={colors.textMuted} accessibilityLabel="Umidade em porcentagem" keyboardType="number-pad" maxLength={3} style={[estilos.campo, estilos.flex]} />
            </View>
            <View style={estilos.pilulas}>
              {DESENCADEADORES.map((d) => (
                <Pilula
                  key={d.valor}
                  rotulo={d.rotulo}
                  marcada={dados.desencadeadores.includes(d.valor)}
                  onPress={() => mudar({ desencadeadores: dados.desencadeadores.includes(d.valor) ? dados.desencadeadores.filter((x) => x !== d.valor) : [...dados.desencadeadores, d.valor] })}
                />
              ))}
            </View>
          </View>

          <TextInput
            value={dados.observacao ?? ''}
            onChangeText={(observacao) => mudar({ observacao })}
            placeholder="Anotação (opcional): o que aconteceu, o que comeu, onde esteve"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Anotação do dia"
            multiline
            maxLength={LIMITE_OBSERVACAO}
            style={estilos.observacao}
          />

          {temFoto ? (
            <View style={estilos.foto}>
              {fotoNova || fotoUrl ? (
                <Image source={{ uri: fotoNova?.uri ?? fotoUrl ?? undefined }} style={estilos.fotoImagem} accessibilityLabel="Foto do dia" />
              ) : (
                <View style={[estilos.fotoImagem, estilos.fotoEspera]}>
                  <ActivityIndicator color={colors.primaryDeep} />
                </View>
              )}
              <View style={estilos.fotoAcoes}>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={pedirFoto}>
                  <Text style={estilos.fotoAcao}>Trocar</Text>
                </Pressable>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={tirarFoto}>
                  <Text style={[estilos.fotoAcao, estilos.fotoRemover]}>Remover</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <Tocavel accessibilityRole="button" onPress={pedirFoto} style={estilos.adicionarFoto}>
              <Icone nome="camera" size={20} />
              <Text style={estilos.adicionarFotoTexto}>Adicionar foto</Text>
            </Tocavel>
          )}

          <Text style={estilos.aviso}>{AVISO_DIARIO}</Text>

          {existente && !somenteLeitura ? (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={confirmarApagar} style={estilos.apagar}>
              <Text style={estilos.apagarTexto}>Apagar o registro deste dia</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      )}

      <View style={estilos.rodape}>
        {somenteLeitura ? <Text style={estilos.leitura}>{motivoSomenteLeitura(limites?.dados, id)}</Text> : null}
        <BotaoPrimario titulo={existente ? 'Salvar alterações' : 'Salvar o dia'} carregando={salvando} desabilitado={carregando || somenteLeitura} onPress={salvar} />
      </View>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 10 },
  intro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted, marginBottom: 2 },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18, gap: 10 },
  cardTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  cardRotulo: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  cardAjuda: { flexShrink: 1, fontFamily: fontFamily.regular, fontSize: 13, color: colors.textMuted },
  pilulas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pilula: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.disabled },
  pilulaMarcada: { backgroundColor: colors.black },
  pilulaTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pilulaTextoMarcado: { color: colors.white },
  campo: { height: 48, borderRadius: 18, paddingHorizontal: 16, backgroundColor: colors.background, fontFamily: fontFamily.medium, fontSize: 14, color: colors.black },
  limpar: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.primaryDeep },
  trilho: { height: 16, borderRadius: 8, backgroundColor: '#E1E6EE', overflow: 'hidden', justifyContent: 'center' },
  preenchido: { height: 16, borderRadius: 8 },
  pontas: { flexDirection: 'row', justifyContent: 'space-between' },
  linhaSintoma: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  adicionar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  observacao: { backgroundColor: colors.surface, borderRadius: 22, padding: 16, minHeight: 90, textAlignVertical: 'top', fontFamily: fontFamily.medium, fontSize: 14, color: colors.black },
  foto: { backgroundColor: colors.surface, borderRadius: 24, padding: 12, gap: 10 },
  fotoImagem: { width: '100%', height: 200, borderRadius: 16, backgroundColor: colors.disabled },
  fotoEspera: { alignItems: 'center', justifyContent: 'center' },
  fotoAcoes: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 },
  fotoAcao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  fotoRemover: { color: colors.danger },
  adicionarFoto: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 54, borderRadius: 27, backgroundColor: colors.surface },
  adicionarFotoTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
  apagar: { alignSelf: 'center', paddingVertical: 10 },
  apagarTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.danger },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, gap: 8 },
  leitura: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.warningText, textAlign: 'center' },
})
