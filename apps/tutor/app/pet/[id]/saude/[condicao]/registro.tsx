import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../../../src/auth/AuthProvider'
import { Tocavel } from '../../../../../src/components/Animacoes'
import { BotaoPrimario } from '../../../../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../../../../src/components/HeroiOnda'
import { Icone } from '../../../../../src/components/Icone'
import { mensagemDeErro } from '../../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../../src/lib/erros'
import { mascaraData, mascaraHora } from '../../../../../src/lib/mascaras'
import { escolherFoto, type AtivoFoto } from '../../../../../src/pets/CampoFoto'
import { repositorioPasseiosLocal } from '../../../../../src/passeios/local'
import { usePets } from '../../../../../src/pets/PetsProvider'
import { dataParaExibicao, dataParaIso } from '../../../../../src/pets/types'
import { motivoSomenteLeitura } from '../../../../../src/premium/limites'
import { useLimitesPlano } from '../../../../../src/premium/useLimitesPlano'
import { parseHorarios } from '../../../../../src/remedios/types'
import {
  apagarRegistro,
  carregarCatalogo,
  carregarCondicao,
  carregarRegistro,
  enviarFotoCondicao,
  removerFotoCondicao,
  salvarRegistro,
  urlsFotosCondicao,
} from '../../../../../src/saude/condicoes'
import { AVISO_CONDICAO, type CampoCondicao, type Condicao } from '../../../../../src/saude/condicoesCatalogo'
import {
  LIMITE_OBSERVACAO_CONDICAO,
  formatarNumero,
  lerNumeroCampo,
  limparDados,
  tomEscala,
  validarRegistro,
  type DadosRegistro,
  type RegistroCondicao,
  type ValorCampo,
} from '../../../../../src/saude/condicoesRegras'
import { isoLocal } from '../../../../../src/saude/diarioRegras'
import { COR_TOM } from '../../../../../src/saude/GraficoDiario'
import { minutosPorDia } from '../../../../../src/saude/obesidade'
import { carregarPesos, registrarPeso, type RegistroPeso } from '../../../../../src/saude/peso'
import { colors } from '../../../../../src/theme/colors'
import { fontFamily } from '../../../../../src/theme/typography'

const p2 = (n: number) => String(n).padStart(2, '0')
const horaDe = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}`

/** Pílula de escolha: tocar de novo desmarca (todo item é opcional). */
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

/** Nota de 0 a 10: toque na barra escolhe; "Limpar" volta a não registrar. */
function Escala({ campo, valor, onMudar }: { campo: Extract<CampoCondicao, { tipo: 'escala' }>; valor: number | null; onMudar: (v: number | null) => void }) {
  const [largura, setLargura] = useState(1)
  const limitar = (n: number) => Math.max(0, Math.min(10, n))
  return (
    <>
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel={`${campo.rotulo}, de 0 a 10`}
        accessibilityValue={valor == null ? { text: 'sem nota' } : { min: 0, max: 10, now: valor }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onMudar(limitar((valor ?? 0) + (e.nativeEvent.actionName === 'increment' ? 1 : -1)))}
        onLayout={(e) => setLargura(e.nativeEvent.layout.width || 1)}
        onPress={(e) => onMudar(limitar(Math.round((e.nativeEvent.locationX / largura) * 10)))}
        hitSlop={{ top: 14, bottom: 14 }}
        style={estilos.trilho}
      >
        {valor == null ? null : <View style={[estilos.preenchido, { width: `${Math.max(valor, 0.4) * 10}%`, backgroundColor: COR_TOM[tomEscala(valor, campo.maiorPior)] }]} />}
      </Pressable>
      <View style={estilos.pontas}>
        <Text style={estilos.cardAjuda}>0</Text>
        {valor == null ? (
          <Text style={estilos.cardAjuda}>Toque na barra</Text>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={`Limpar a nota de ${campo.rotulo}`} hitSlop={10} onPress={() => onMudar(null)}>
            <Text style={estilos.limpar}>{valor}/10 · Limpar</Text>
          </Pressable>
        )}
        <Text style={estilos.cardAjuda}>10</Text>
      </View>
    </>
  )
}

/**
 * Registro de uma condição. Os campos vêm do catálogo (glicemia e insulina
 * para diabetes, duração para a crise de epilepsia, e assim por diante);
 * tudo é opcional. Com `registro` na rota, corrige um registro existente.
 */
export default function TelaRegistroCondicao() {
  const { id, condicao: condicaoId, registro: registroId } = useLocalSearchParams<{ id: string; condicao: string; registro?: string }>()
  const { user } = useAuth()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [definicao, setDefinicao] = useState<Condicao | null>(null)
  const [existente, setExistente] = useState<RegistroCondicao | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [valores, setValores] = useState<Record<string, ValorCampo>>({})
  const [numeros, setNumeros] = useState<Record<string, string>>({})
  const [data, setData] = useState(() => dataParaExibicao(isoLocal(new Date())))
  const [hora, setHora] = useState(() => horaDe(new Date()))
  const [observacao, setObservacao] = useState('')
  const [fotoNova, setFotoNova] = useState<AtivoFoto | null>(null)
  const [fotoSalva, setFotoSalva] = useState<string | null>(null)
  const [fotoUrl, setFotoUrl] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [ultimoPeso, setUltimoPeso] = useState<RegistroPeso | null>(null)
  const [minutos, setMinutos] = useState<Map<string, number>>(() => new Map())

  useEffect(() => {
    if (!id || !condicaoId) return
    let vivo = true
    Promise.all([carregarCatalogo(), carregarCondicao(condicaoId), registroId ? carregarRegistro(registroId) : null]).then(
      ([catalogo, condicao, registro]) => {
        if (!vivo) return
        const def = condicao && condicao.pet_id === id ? catalogo.find((c) => c.tipo === condicao.tipo) : undefined
        if (!def || (registroId && (!registro || registro.condicao_id !== condicaoId))) return setErro('Este registro não está mais disponível.')
        if (registro) {
          const limpos = limparDados(def, registro.dados)
          const quando = new Date(registro.registrado_em)
          setExistente(registro)
          setValores(limpos)
          setNumeros(Object.fromEntries(def.campos.flatMap((c) => (c.tipo === 'numero' && typeof limpos[c.chave] === 'number' ? [[c.chave, formatarNumero(limpos[c.chave] as number)]] : []))))
          setData(dataParaExibicao(isoLocal(quando)))
          setHora(horaDe(quando))
          setObservacao(registro.observacao ?? '')
          setFotoSalva(registro.foto_path)
          if (registro.foto_path) {
            const caminho = registro.foto_path
            urlsFotosCondicao([caminho]).then((urls) => vivo && setFotoUrl(urls[caminho] ?? null), () => undefined)
          }
        }
        setDefinicao(def)
      },
      (e) => vivo && setErro(mensagemDeErro(textoDeErro(e))),
    )
    return () => {
      vivo = false
    }
  }, [id, condicaoId, registroId])

  // Obesidade: sugere o que já está em Peso e em Passeios, sem preencher sozinho.
  const obesidade = definicao?.tipo === 'obesidade'
  const usuarioId = user?.id
  useEffect(() => {
    if (!obesidade || !id || !usuarioId) return
    let vivo = true
    carregarPesos(id).then((lista) => vivo && setUltimoPeso(lista.at(-1) ?? null), () => undefined)
    repositorioPasseiosLocal(usuarioId).carregar().then((lista) => vivo && setMinutos(minutosPorDia(lista, id)), () => undefined)
    return () => {
      vivo = false
    }
  }, [obesidade, id, usuarioId])

  if (!pet) return <View style={estilos.tela} />

  function sugestao(chave: string): { texto: string; valor: number } | null {
    if (!obesidade) return null
    if (chave === 'peso' && ultimoPeso) return { texto: `Usar ${formatarNumero(ultimoPeso.peso)} kg, de ${dataParaExibicao(ultimoPeso.medido_em)}`, valor: ultimoPeso.peso }
    const doDia = minutos.get(dataParaIso(data) ?? '')
    if (chave === 'atividade' && doDia) return { texto: `Usar ${doDia} min dos passeios do dia`, valor: doDia }
    return null
  }

  const definir = (chave: string, valor: ValorCampo | null) =>
    setValores((v) => {
      const novo = { ...v }
      if (valor == null) delete novo[chave]
      else novo[chave] = valor
      return novo
    })

  function alternarMulti(chave: string, opcao: string) {
    const atual = Array.isArray(valores[chave]) ? (valores[chave] as string[]) : []
    const novo = atual.includes(opcao) ? atual.filter((o) => o !== opcao) : [...atual, opcao]
    definir(chave, novo.length > 0 ? novo : null)
  }

  function pedirFoto() {
    const escolher = (origem: 'galeria' | 'camera') => () => {
      escolherFoto(origem, false).then((f) => f && setFotoNova(f), () => undefined)
    }
    Alert.alert('Foto do registro', 'Fotos no mesmo ângulo e na mesma luz ajudam a comparar a evolução.', [
      { text: 'Galeria', onPress: escolher('galeria') },
      { text: 'Câmera', onPress: escolher('camera') },
      { text: 'Cancelar', style: 'cancel' },
    ])
  }

  function tirarFoto() {
    setFotoNova(null)
    setFotoSalva(null)
    setFotoUrl(null)
  }

  async function salvar() {
    if (!pet || !user || !definicao || !condicaoId) return
    const bruto: Record<string, unknown> = { ...valores }
    for (const campo of definicao.campos) {
      if (campo.tipo !== 'numero') continue
      const lido = lerNumeroCampo(campo, numeros[campo.chave] ?? '')
      if (lido === undefined) {
        return Alert.alert(campo.rotulo, `Digite um número de ${formatarNumero(campo.min)} a ${formatarNumero(campo.max)}${campo.decimais === 0 ? ', sem casas decimais' : ''}.`)
      }
      if (lido == null) delete bruto[campo.chave]
      else bruto[campo.chave] = lido
    }
    const dados: DadosRegistro = limparDados(definicao, bruto)
    const anotacao = observacao.trim() || null
    const problema = validarRegistro(dados, anotacao, Boolean(fotoNova || fotoSalva))
    if (problema) return Alert.alert('Confira o registro', problema)

    const dia = dataParaIso(data)
    const [horario] = parseHorarios(hora)
    if (!dia || !horario) return Alert.alert('Quando foi', 'Confira a data (DD/MM/AAAA) e a hora (HH:MM).')
    const instante = new Date(`${dia}T${horario}:00`)
    if (Number.isNaN(instante.getTime()) || instante.getTime() > Date.now() + 5 * 60_000) return Alert.alert('Quando foi', 'A data e a hora não podem estar no futuro.')

    setSalvando(true)
    let enviada: string | null = null
    try {
      if (fotoNova) enviada = await enviarFotoCondicao(user.id, pet.id, fotoNova.uri, fotoNova.mimeType)
      const foto = enviada ?? fotoSalva
      await salvarRegistro(condicaoId, { registrado_em: instante.toISOString(), dados, observacao: anotacao, foto_path: foto }, existente?.id)
      // A foto antiga só sai depois que o registro novo está gravado.
      if (existente?.foto_path && existente.foto_path !== foto) await removerFotoCondicao(existente.foto_path)
      // O peso de hoje vale também para a tela Peso e a ficha do pet.
      const peso = dados.peso
      if (obesidade && typeof peso === 'number' && dia === isoLocal(new Date()) && peso !== existente?.dados.peso) {
        await registrarPeso(pet.id, peso).catch(() => Alert.alert('Registro salvo', 'Só não deu para atualizar a tela Peso. Registre o peso por lá quando puder.'))
      }
      router.back()
    } catch (e) {
      if (enviada) await removerFotoCondicao(enviada)
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  function confirmarApagar() {
    if (!existente) return
    Alert.alert('Apagar este registro?', 'Os itens, a anotação e a foto deste registro serão apagados. Não dá para desfazer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          try {
            await apagarRegistro(existente)
            router.back()
          } catch (e) {
            Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e)))
          }
        },
      },
    ])
  }

  function campo(c: CampoCondicao) {
    const valor = valores[c.chave]
    const dica = c.tipo === 'numero' ? sugestao(c.chave) : null
    return (
      <View key={c.chave} style={estilos.card}>
        <Text style={estilos.cardRotulo}>{c.rotulo}</Text>
        {c.ajuda ? <Text style={estilos.cardAjuda}>{c.ajuda}</Text> : null}
        {c.tipo === 'escala' ? <Escala campo={c} valor={typeof valor === 'number' ? valor : null} onMudar={(v) => definir(c.chave, v)} /> : null}
        {c.tipo === 'numero' ? (
          <View style={estilos.linhaNumero}>
            <TextInput
              value={numeros[c.chave] ?? ''}
              onChangeText={(t) => setNumeros((n) => ({ ...n, [c.chave]: t }))}
              placeholder="—"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel={`${c.rotulo}, em ${c.unidade}`}
              keyboardType={c.decimais === 0 ? 'number-pad' : 'decimal-pad'}
              maxLength={8}
              style={[estilos.entrada, estilos.entradaNumero]}
            />
            <Text style={estilos.unidade}>{c.unidade}</Text>
          </View>
        ) : null}
        {dica && !numeros[c.chave]?.trim() ? (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setNumeros((n) => ({ ...n, [c.chave]: formatarNumero(dica.valor) }))}>
            <Text style={estilos.limpar}>{dica.texto}</Text>
          </Pressable>
        ) : null}
        {obesidade && c.chave === 'peso' ? <Text style={estilos.cardAjuda}>O peso de hoje também vai para a tela Peso.</Text> : null}
        {c.tipo === 'opcao' ? (
          <View style={estilos.pilulas}>
            {c.opcoes.map((o) => (
              <Pilula key={o.valor} rotulo={o.rotulo} marcada={valor === o.valor} onPress={() => definir(c.chave, valor === o.valor ? null : o.valor)} />
            ))}
          </View>
        ) : null}
        {c.tipo === 'multi' ? (
          <View style={estilos.pilulas}>
            {c.opcoes.map((o) => (
              <Pilula key={o.valor} rotulo={o.rotulo} marcada={Array.isArray(valor) && valor.includes(o.valor)} onPress={() => alternarMulti(c.chave, o.valor)} />
            ))}
          </View>
        ) : null}
        {c.tipo === 'sim_nao' ? (
          <View style={estilos.pilulas}>
            <Pilula rotulo="Sim" marcada={valor === true} onPress={() => definir(c.chave, valor === true ? null : true)} />
            <Pilula rotulo="Não" marcada={valor === false} onPress={() => definir(c.chave, valor === false ? null : false)} />
          </View>
        ) : null}
        {c.tipo === 'texto' ? (
          <TextInput
            value={typeof valor === 'string' ? valor : ''}
            onChangeText={(t) => definir(c.chave, t || null)}
            placeholder="Opcional"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={c.rotulo}
            maxLength={c.limite}
            style={estilos.entrada}
          />
        ) : null}
      </View>
    )
  }

  const nome = definicao?.registro.singular ?? 'registro'
  const temFoto = Boolean(fotoNova || fotoSalva)

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda icone="coracao" subtitulo={definicao ? `${pet.nome} · ${definicao.nome}` : pet.nome} titulo={existente ? `Corrigir ${nome}` : `Registrar ${nome}`} />
      {!definicao ? (
        <View style={estilos.centro}>{erro ? <Text style={estilos.erro}>{erro}</Text> : <ActivityIndicator color={colors.primaryDeep} />}</View>
      ) : (
        <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={estilos.intro}>Preencha só o que você observou ou mediu. Tudo é opcional.</Text>

          <View style={estilos.card}>
            <Text style={estilos.cardRotulo}>Quando foi</Text>
            <View style={estilos.linhaNumero}>
              <TextInput value={data} onChangeText={(t) => setData(mascaraData(t))} placeholder="DD/MM/AAAA" placeholderTextColor={colors.textMuted} accessibilityLabel="Data" keyboardType="number-pad" maxLength={10} style={[estilos.entrada, estilos.flex]} />
              <TextInput value={hora} onChangeText={(t) => setHora(mascaraHora(t))} placeholder="HH:MM" placeholderTextColor={colors.textMuted} accessibilityLabel="Hora" keyboardType="number-pad" maxLength={5} style={[estilos.entrada, estilos.entradaHora]} />
            </View>
          </View>

          {definicao.campos.map(campo)}

          <TextInput
            value={observacao}
            onChangeText={setObservacao}
            placeholder="Anotação (opcional)"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Anotação"
            multiline
            maxLength={LIMITE_OBSERVACAO_CONDICAO}
            style={estilos.observacao}
          />

          {temFoto ? (
            <View style={estilos.foto}>
              {fotoNova || fotoUrl ? (
                <Image source={{ uri: fotoNova?.uri ?? fotoUrl ?? undefined }} style={estilos.fotoImagem} accessibilityLabel="Foto do registro" />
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
                  <Text style={[estilos.fotoAcao, estilos.perigo]}>Remover</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <Tocavel accessibilityRole="button" onPress={pedirFoto} style={estilos.adicionarFoto}>
              <Icone nome="camera" size={20} />
              <Text style={estilos.adicionarFotoTexto}>Adicionar foto</Text>
            </Tocavel>
          )}

          <Text style={estilos.aviso}>{AVISO_CONDICAO}</Text>

          {existente && !somenteLeitura ? (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={confirmarApagar} style={estilos.apagar}>
              <Text style={[estilos.fotoAcao, estilos.perigo]}>Apagar este registro</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      )}

      <View style={estilos.rodape}>
        {somenteLeitura ? <Text style={estilos.leitura}>{motivoSomenteLeitura(limites?.dados, id)}</Text> : null}
        <BotaoPrimario titulo={existente ? 'Salvar alterações' : 'Salvar'} carregando={salvando} desabilitado={!definicao || somenteLeitura} onPress={salvar} />
      </View>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center' },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 10 },
  intro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted, marginBottom: 2 },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18, gap: 10 },
  cardRotulo: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  cardAjuda: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: -4 },
  pilulas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pilula: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.disabled },
  pilulaMarcada: { backgroundColor: colors.black },
  pilulaTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pilulaTextoMarcado: { color: colors.white },
  linhaNumero: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  entrada: { height: 48, borderRadius: 18, paddingHorizontal: 16, backgroundColor: colors.background, fontFamily: fontFamily.medium, fontSize: 15, color: colors.black },
  entradaNumero: { width: 130, fontFamily: fontFamily.bold, fontSize: 18 },
  entradaHora: { width: 96 },
  unidade: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.textMuted },
  limpar: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.primaryDeep },
  trilho: { height: 16, borderRadius: 8, backgroundColor: '#E1E6EE', overflow: 'hidden', justifyContent: 'center' },
  preenchido: { height: 16, borderRadius: 8 },
  pontas: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  observacao: { backgroundColor: colors.surface, borderRadius: 22, padding: 16, minHeight: 90, textAlignVertical: 'top', fontFamily: fontFamily.medium, fontSize: 14, color: colors.black },
  foto: { backgroundColor: colors.surface, borderRadius: 24, padding: 12, gap: 10 },
  fotoImagem: { width: '100%', height: 200, borderRadius: 16, backgroundColor: colors.disabled },
  fotoEspera: { alignItems: 'center', justifyContent: 'center' },
  fotoAcoes: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 },
  fotoAcao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  perigo: { color: colors.danger },
  adicionarFoto: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 54, borderRadius: 27, backgroundColor: colors.surface },
  adicionarFotoTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
  apagar: { alignSelf: 'center', paddingVertical: 10 },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, gap: 8 },
  leitura: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.warningText, textAlign: 'center' },
})
