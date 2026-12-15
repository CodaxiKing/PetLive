import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react'
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../src/auth/AuthProvider'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { EstadoTela } from '../../../src/components/EstadoTela'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { Icone } from '../../../src/components/Icone'
import { Interruptor } from '../../../src/components/Interruptor'
import { useLembretes } from '../../../src/lembretes/LembretesProvider'
import type { Lembrete } from '../../../src/lembretes/types'
import { mensagemDeErro } from '../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../src/lib/erros'
import { pedirPermissao } from '../../../src/notificacoes/notificacoes'
import { agendarUmLembrete, cancelarLembrete } from '../../../src/notificacoes/sincronizarLembretes'
import { escolherFoto } from '../../../src/pets/CampoFoto'
import { usePets } from '../../../src/pets/PetsProvider'
import {
  adiarLembreteDiario,
  apagarDia,
  AVISO_DIARIO,
  carregarAlertas,
  carregarDia,
  carregarLembreteDiario,
  definirLembreteDiario,
  diaIso,
  INDICADORES,
  LIMITE_SINTOMAS,
  rotuloDia,
  salvarDia,
  SINTOMAS_SUGERIDOS,
  urlFotoSintoma,
  validarDia,
  type AlertaDiario,
  type Indicador,
  type RegistroDiario,
  type SintomaForm,
  type Valores,
} from '../../../src/saude/diario'
import { colors } from '../../../src/theme/colors'
import { shadow } from '../../../src/theme/tokens'
import { fontFamily } from '../../../src/theme/typography'

let sequencia = 0
const novaChave = () => `s${Date.now()}-${sequencia++}`

/** Miniatura da foto do sintoma: a recém-escolhida ou a guardada (link temporário). */
function FotoSintoma({ sintoma }: { sintoma: SintomaForm }) {
  const [guardada, setGuardada] = useState<{ caminho: string; url: string | null } | null>(null)
  const caminho = sintoma.fotoNova ? null : sintoma.foto_path
  useEffect(() => {
    if (!caminho) return
    let vivo = true
    urlFotoSintoma(caminho).then((url) => vivo && setGuardada({ caminho, url }), () => undefined)
    return () => {
      vivo = false
    }
  }, [caminho])
  const uri = sintoma.fotoNova?.uri ?? (guardada?.caminho === caminho ? guardada.url : null)
  if (!uri) return <View style={[estilos.miniatura, estilos.miniaturaVazia]} />
  return <Image source={{ uri }} style={estilos.miniatura} accessibilityLabel={`Foto de ${sintoma.nome || 'sintoma'}`} />
}

/** Aviso de alteração relevante: sem diagnóstico, com o caminho para clínicas e SOS. */
function CartaoAlerta({ alerta }: { alerta: AlertaDiario }) {
  return (
    <View style={[estilos.alerta, alerta.urgente && estilos.alertaUrgente]} accessibilityRole="alert">
      <View style={estilos.alertaTopo}>
        <Icone nome="alerta" size={20} cor={alerta.urgente ? colors.emergency : colors.warningText} espessura={2.2} />
        <Text style={[estilos.alertaTitulo, { color: alerta.urgente ? colors.emergency : colors.warningText }]}>{alerta.titulo}</Text>
      </View>
      <Text style={estilos.alertaTexto}>{alerta.texto}</Text>
      <View style={estilos.alertaAcoes}>
        <Pressable accessibilityRole="button" onPress={() => router.push('/mapa')} style={estilos.alertaBotao}>
          <Icone nome="local" size={16} />
          <Text style={estilos.alertaBotaoTexto}>Clínicas por perto</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push('/sos')} style={[estilos.alertaBotao, alerta.urgente && estilos.alertaBotaoSos]}>
          <Icone nome="cruz" size={16} cor={alerta.urgente ? colors.white : colors.black} espessura={2.4} />
          <Text style={[estilos.alertaBotaoTexto, alerta.urgente && { color: colors.white }]}>SOS</Text>
        </Pressable>
      </View>
    </View>
  )
}

/**
 * Diário de saúde, registro rápido do dia: um toque por item, sintomas com
 * anotação e foto, e o aviso quando algo se repete por vários dias. O app
 * organiza os registros e não faz diagnóstico.
 */
export default function TelaDiario() {
  const params = useLocalSearchParams<{ id: string; data?: string }>()
  const id = params.id
  const { user } = useAuth()
  const { pets } = usePets()
  const { recarregar: recarregarLembretes } = useLembretes()
  const pet = pets.find((p) => p.id === id) ?? null
  const [hoje] = useState(diaIso)
  const data = params.data && /^\d{4}-\d{2}-\d{2}$/.test(params.data) && params.data <= hoje ? params.data : hoje

  const [estado, setEstado] = useState<'carregando' | 'erro' | 'pronto'>('carregando')
  const [erro, setErro] = useState('')
  const [registro, setRegistro] = useState<RegistroDiario | null>(null)
  const [valores, setValores] = useState<Valores>({})
  const [anotacao, setAnotacao] = useState('')
  const [sintomas, setSintomas] = useState<SintomaForm[]>([])
  const [alertas, setAlertas] = useState<AlertaDiario[]>([])
  const [lembrete, setLembrete] = useState<Lembrete | null>(null)
  const [mudandoLembrete, setMudandoLembrete] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null)

  const preencher = useCallback((r: RegistroDiario | null) => {
    setRegistro(r)
    setValores(r ? Object.fromEntries(INDICADORES.map((i) => [i.chave, r[i.chave]])) : {})
    setAnotacao(r?.anotacao ?? '')
    setSintomas((r?.sintomas ?? []).map((s) => ({ chave: s.id, id: s.id, nome: s.nome, anotacao: s.anotacao ?? '', foto_path: s.foto_path })))
  }, [])

  const buscar = useCallback(() => {
    if (!id) return
    Promise.all([carregarDia(id, data), carregarAlertas(id).catch(() => []), carregarLembreteDiario(id).catch(() => null)]).then(
      ([r, avisos, l]) => {
        preencher(r)
        setAlertas(avisos)
        setLembrete(l)
        setEstado('pronto')
      },
      (e: unknown) => {
        setErro(mensagemDeErro(textoDeErro(e)))
        setEstado('erro')
      },
    )
  }, [id, data, preencher])

  // Só ao abrir: voltar de outra tela não apaga o que está sendo preenchido.
  useEffect(() => buscar(), [buscar])
  const carregar = () => {
    setEstado('carregando')
    buscar()
  }

  if (!pet) return <View style={estilos.tela} />
  const titular = pet.tutor_id === user?.id
  const artigo = pet.sexo === 'femea' ? 'a' : 'o'

  function marcar(chave: Indicador, valor: string) {
    setValores((v) => ({ ...v, [chave]: v[chave] === valor ? null : valor }))
  }

  function adicionarSintoma(nome = '') {
    if (sintomas.length >= LIMITE_SINTOMAS) {
      Alert.alert('Limite de sintomas', `Cada dia aceita até ${LIMITE_SINTOMAS} sintomas. Use a anotação do dia para o restante.`)
      return
    }
    setSintomas((lista) => [...lista, { chave: novaChave(), nome, anotacao: '', foto_path: null }])
  }

  function mudarSintoma(chave: string, mudanca: Partial<SintomaForm>) {
    setSintomas((lista) => lista.map((s) => (s.chave === chave ? { ...s, ...mudanca } : s)))
  }

  function pedirFoto(sintoma: SintomaForm) {
    const escolher = (origem: 'galeria' | 'camera') => () => {
      escolherFoto(origem, false).then((foto) => foto && mudarSintoma(sintoma.chave, { fotoNova: foto }), () => undefined)
    }
    const temFoto = Boolean(sintoma.fotoNova || sintoma.foto_path)
    Alert.alert('Foto do sintoma', 'Só quem cuida do pet vê esta foto.', [
      { text: 'Cancelar', style: 'cancel' },
      ...(temFoto ? [{ text: 'Remover foto', style: 'destructive' as const, onPress: () => mudarSintoma(sintoma.chave, { fotoNova: null, foto_path: null }) }] : []),
      { text: 'Galeria', onPress: escolher('galeria') },
      { text: 'Câmera', onPress: escolher('camera') },
    ])
  }

  async function salvar() {
    if (!pet || !user) return
    const falta = validarDia(valores, anotacao, sintomas)
    if (falta) {
      Alert.alert('Falta pouco', falta)
      return
    }
    setSalvando(true)
    try {
      const resultado = await salvarDia(user.id, pet.id, data, valores, anotacao, sintomas)
      // Diário de hoje feito: o lembrete de hoje passa para amanhã.
      if (data === hoje && lembrete?.ativo) {
        const adiado = await adiarLembreteDiario(lembrete).catch(() => null)
        if (adiado) {
          setLembrete(adiado)
          await agendarUmLembrete(adiado).catch(() => undefined)
          recarregarLembretes().catch(() => undefined)
        }
      }
      if (resultado.alertas.length) {
        // Fica na tela para o tutor ler o aviso e ter os atalhos à mão.
        preencher(await carregarDia(pet.id, data))
        setAlertas(resultado.alertas)
        rolagem.current?.scrollTo({ y: 0, animated: true })
        const urgente = resultado.alertas.some((a) => a.urgente)
        Alert.alert(
          'Registro guardado',
          `${urgente ? 'Alguns sinais pedem atenção agora' : 'Alguns sinais vêm se repetindo'}. Veja o aviso no topo da tela.\n\n${AVISO_DIARIO}`,
        )
      } else {
        router.back()
      }
    } catch (e) {
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  function confirmarApagar() {
    if (!registro || !user) return
    Alert.alert('Apagar este registro?', `O diário de ${rotuloDia(data, hoje).toLowerCase()} e as fotos dos sintomas serão apagados.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => {
          apagarDia(user.id, registro).then(
            () => router.back(),
            (e: unknown) => Alert.alert('Não deu para apagar', mensagemDeErro(textoDeErro(e))),
          )
        },
      },
    ])
  }

  async function alternarLembrete() {
    if (!pet || mudandoLembrete) return
    const ligar = !lembrete?.ativo
    setMudandoLembrete(true)
    try {
      if (ligar) await pedirPermissao().catch(() => undefined)
      const gravado = await definirLembreteDiario(pet, ligar, data === hoje && Boolean(registro))
      setLembrete(gravado)
      await (gravado.ativo ? agendarUmLembrete(gravado) : cancelarLembrete(gravado.id)).catch(() => undefined)
      recarregarLembretes().catch(() => undefined)
    } catch (e) {
      Alert.alert('Não deu para mudar o lembrete', mensagemDeErro(textoDeErro(e)))
    } finally {
      setMudandoLembrete(false)
    }
  }

  const sugestoes = SINTOMAS_SUGERIDOS.filter((s) => !sintomas.some((x) => x.nome.trim().toLowerCase() === s.toLowerCase()))

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda subtitulo={`${pet.nome} · ${rotuloDia(data, hoje)}`} titulo="Diário de saúde" />
      {estado === 'carregando' ? (
        <EstadoTela tipo="carregando" />
      ) : estado === 'erro' ? (
        <EstadoTela tipo="erro" texto={erro} onTentar={carregar} />
      ) : (
        <>
          <ScrollView ref={rolagem} contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {alertas.map((a) => (
              <CartaoAlerta key={a.indicador} alerta={a} />
            ))}

            <View style={estilos.topo}>
              <Text style={estilos.pergunta}>
                {data === hoje ? `Como ${artigo} ${pet.nome} está hoje?` : `Como ${artigo} ${pet.nome} estava?`}
              </Text>
              <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push({ pathname: '/pet/[id]/diario-historico', params: { id: pet.id } })}>
                <Text style={estilos.link}>Histórico ›</Text>
              </Pressable>
            </View>
            <Text style={estilos.dica}>Toque só no que você observou. O que ficar em branco não entra no registro.</Text>

            {INDICADORES.map((indicador) => (
              <View key={indicador.chave} style={estilos.item} accessibilityRole="radiogroup" accessibilityLabel={indicador.rotulo}>
                <Text style={estilos.itemRotulo}>{indicador.rotulo}</Text>
                <View style={estilos.opcoes}>
                  {indicador.opcoes.map((opcao) => {
                    const ativa = valores[indicador.chave] === opcao.valor
                    return (
                      <Pressable
                        key={opcao.valor}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: ativa }}
                        accessibilityLabel={`${indicador.rotulo}: ${opcao.rotulo}`}
                        onPress={() => marcar(indicador.chave, opcao.valor)}
                        style={[estilos.opcao, ativa && estilos.opcaoAtiva]}
                      >
                        <Text style={[estilos.opcaoTexto, ativa && estilos.opcaoTextoAtivo]}>{opcao.rotulo}</Text>
                      </Pressable>
                    )
                  })}
                </View>
              </View>
            ))}

            <Text style={estilos.secao}>Outros sintomas</Text>
            {sintomas.map((s) => (
              <View key={s.chave} style={estilos.sintoma}>
                <View style={estilos.sintomaLinha}>
                  <TextInput
                    value={s.nome}
                    onChangeText={(nome) => mudarSintoma(s.chave, { nome })}
                    placeholder="Nome do sintoma"
                    placeholderTextColor={colors.textMuted}
                    accessibilityLabel="Nome do sintoma"
                    maxLength={60}
                    style={estilos.sintomaNome}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remover ${s.nome || 'sintoma'}`}
                    hitSlop={10}
                    onPress={() => setSintomas((lista) => lista.filter((x) => x.chave !== s.chave))}
                  >
                    <Text style={estilos.remover}>Remover</Text>
                  </Pressable>
                </View>
                <TextInput
                  value={s.anotacao}
                  onChangeText={(texto) => mudarSintoma(s.chave, { anotacao: texto })}
                  placeholder="Anotação (opcional): quando, quantas vezes..."
                  placeholderTextColor={colors.textMuted}
                  accessibilityLabel={`Anotação de ${s.nome || 'sintoma'}`}
                  multiline
                  maxLength={300}
                  style={estilos.sintomaNota}
                />
                <Pressable accessibilityRole="button" onPress={() => pedirFoto(s)} style={estilos.fotoLinha}>
                  {s.fotoNova || s.foto_path ? <FotoSintoma sintoma={s} /> : <Icone nome="camera" size={18} cor={colors.primaryDeep} />}
                  <Text style={estilos.link}>{s.fotoNova || s.foto_path ? 'Trocar ou remover a foto' : 'Adicionar foto'}</Text>
                </Pressable>
              </View>
            ))}
            <View style={estilos.opcoes}>
              {sugestoes.map((nome) => (
                <Pressable key={nome} accessibilityRole="button" accessibilityLabel={`Adicionar ${nome}`} onPress={() => adicionarSintoma(nome)} style={estilos.opcao}>
                  <Text style={estilos.opcaoTexto}>+ {nome}</Text>
                </Pressable>
              ))}
              <Pressable accessibilityRole="button" onPress={() => adicionarSintoma()} style={[estilos.opcao, estilos.opcaoOutro]}>
                <Text style={[estilos.opcaoTexto, { color: colors.primaryDeep }]}>+ Outro sintoma</Text>
              </Pressable>
            </View>

            <Text style={estilos.secao}>Anotação do dia</Text>
            <TextInput
              value={anotacao}
              onChangeText={setAnotacao}
              placeholder="Algo diferente hoje? (opcional)"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="Anotação do dia"
              multiline
              maxLength={500}
              style={estilos.anotacao}
            />

            {titular ? (
              <View style={estilos.lembrete}>
                <View style={estilos.flex}>
                  <Text style={estilos.itemRotulo}>Lembrar todo dia</Text>
                  <Text style={estilos.lembreteSub}>Um aviso no fim da tarde nos dias em que o diário ainda não foi preenchido.</Text>
                </View>
                <Interruptor ligado={Boolean(lembrete?.ativo)} onToggle={alternarLembrete} rotulo="Lembrar todo dia de preencher o diário" desabilitado={mudandoLembrete} />
              </View>
            ) : null}

            <Text style={estilos.aviso}>{AVISO_DIARIO}</Text>

            {registro ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={confirmarApagar} style={estilos.apagar}>
                <Text style={estilos.apagarTexto}>Apagar este registro</Text>
              </Pressable>
            ) : null}
          </ScrollView>

          <View style={estilos.rodape}>
            <BotaoPrimario titulo={registro ? 'Atualizar registro' : data === hoje ? 'Salvar registro de hoje' : 'Salvar registro'} carregando={salvando} onPress={salvar} />
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 10 },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 4 },
  pergunta: { flex: 1, fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
  link: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  dica: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginBottom: 2 },
  item: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 16, gap: 10, ...shadow.card },
  itemRotulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  opcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcao: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center', backgroundColor: colors.disabled },
  opcaoAtiva: { backgroundColor: colors.black },
  opcaoOutro: { backgroundColor: colors.primarySurface },
  opcaoTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  opcaoTextoAtivo: { color: colors.white },
  secao: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black, marginTop: 10 },
  sintoma: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 10, ...shadow.card },
  sintomaLinha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sintomaNome: { flex: 1, fontFamily: fontFamily.bold, fontSize: 15, color: colors.black, paddingVertical: 4 },
  sintomaNota: { backgroundColor: colors.background, borderRadius: 16, padding: 12, minHeight: 48, fontFamily: fontFamily.medium, fontSize: 14, color: colors.black },
  remover: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.danger },
  fotoLinha: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  miniatura: { width: 56, height: 56, borderRadius: 14 },
  miniaturaVazia: { backgroundColor: colors.disabled },
  anotacao: { backgroundColor: colors.surface, borderRadius: 22, padding: 16, minHeight: 80, fontFamily: fontFamily.medium, fontSize: 14, color: colors.black, textAlignVertical: 'top' },
  lembrete: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.surface, borderRadius: 24, padding: 16, marginTop: 6, ...shadow.card },
  lembreteSub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 2 },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 17, color: colors.textMuted, textAlign: 'center', marginTop: 8, paddingHorizontal: 12 },
  apagar: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  apagarTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.danger },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
  alerta: { backgroundColor: colors.warningSurface, borderRadius: 24, padding: 16, gap: 8 },
  alertaUrgente: { backgroundColor: colors.healthSurface },
  alertaTopo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  alertaTitulo: { flex: 1, fontFamily: fontFamily.bold, fontSize: 16 },
  alertaTexto: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.black },
  alertaAcoes: { flexDirection: 'row', gap: 8, marginTop: 2 },
  alertaBotao: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.white },
  alertaBotaoSos: { backgroundColor: colors.emergency },
  alertaBotaoTexto: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.black },
})
