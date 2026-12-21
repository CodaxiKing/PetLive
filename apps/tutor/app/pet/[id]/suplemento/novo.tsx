import { useState } from 'react'
import { Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../../src/auth/AuthProvider'
import { Tocavel } from '../../../../src/components/Animacoes'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { Campo } from '../../../../src/components/Campo'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { Icone } from '../../../../src/components/Icone'
import { Interruptor } from '../../../../src/components/Interruptor'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { mascaraHora } from '../../../../src/lib/mascaras'
import { escolherFoto, type AtivoFoto } from '../../../../src/pets/CampoFoto'
import { usePets } from '../../../../src/pets/PetsProvider'
import { hojeIso } from '../../../../src/remedios/doses'
import { useRemedios } from '../../../../src/remedios/RemediosProvider'
import {
  AVISO_SUPLEMENTO,
  CATEGORIAS_SUPLEMENTO,
  SUPLEMENTO_FORM_VAZIO,
  UNIDADES_ESTOQUE,
  formComProduto,
  montarSuplemento,
  type SuplementoForm,
} from '../../../../src/remedios/suplementos'
import { LerCodigoBarras } from '../../../../src/remedios/LerCodigoBarras'
import { criarSuplemento, enviarFotoEmbalagem, produtoPorCodigo, removerFotoEmbalagem } from '../../../../src/remedios/suplementosDados'
import { parseHorarios } from '../../../../src/remedios/types'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

const FREQUENCIAS: { rotulo: string; horarios: string[] }[] = [
  { rotulo: '1x ao dia', horarios: ['08:00'] },
  { rotulo: '2x ao dia', horarios: ['08:00', '20:00'] },
  { rotulo: '3x ao dia', horarios: ['08:00', '14:00', '20:00'] },
]

const DURACOES: { rotulo: string; dias: number | null }[] = [
  { rotulo: 'Contínuo', dias: null },
  { rotulo: '30 dias', dias: 30 },
  { rotulo: '60 dias', dias: 60 },
  { rotulo: '90 dias', dias: 90 },
]

function Pilula({ rotulo, ativa, onPress }: { rotulo: string; ativa: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: ativa }} onPress={onPress} style={[estilos.pill, ativa && estilos.pillAtiva]}>
      <Text style={[estilos.pillTexto, ativa && estilos.pillTextoAtivo]}>{rotulo}</Text>
    </Pressable>
  )
}

/**
 * Novo suplemento: nome, categoria, dose e frequência indicadas pelo
 * veterinário, horários, duração, estoque (embalagem, quanto tem, quanto
 * gasta por dose e preço) e foto da embalagem. Começa hoje.
 */
export default function NovoSuplemento() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { user } = useAuth()
  const { pets } = usePets()
  const { recarregar } = useRemedios()
  const pet = pets.find((p) => p.id === id) ?? null

  const [form, setForm] = useState<SuplementoForm>(SUPLEMENTO_FORM_VAZIO)
  const [foto, setFoto] = useState<AtivoFoto | null>(null)
  const [novoHorario, setNovoHorario] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [lendo, setLendo] = useState(false)

  async function aoLerCodigo(codigo: string) {
    setLendo(false)
    let produto = null
    try {
      produto = await produtoPorCodigo(codigo)
    } catch {
      // Sem conexão: guarda só o código; o tutor preenche o resto.
    }
    setForm((f) => formComProduto(f, codigo, produto))
    if (produto) Alert.alert('Produto encontrado', `Preenchemos com ${produto.nome}. Confira a dose indicada pelo veterinário.`)
    else Alert.alert('Código guardado', 'É a primeira vez deste produto na sua conta. Preencha os dados; da próxima vez o PetLive já reconhece.')
  }
  const mudar = (parte: Partial<SuplementoForm>) => setForm((f) => ({ ...f, ...parte }))

  function adicionarHorario() {
    const [hora] = parseHorarios(novoHorario ?? '')
    if (!hora) return Alert.alert('Horário inválido', 'Use o formato HH:MM, por exemplo 14:00.')
    mudar({ horarios: [...new Set([...form.horarios, hora])].sort() })
    setNovoHorario(null)
  }

  function pedirFoto() {
    const escolher = (origem: 'galeria' | 'camera') => () => {
      escolherFoto(origem, false).then((f) => f && setFoto(f), () => undefined)
    }
    Alert.alert('Foto da embalagem', 'Ajuda a reconhecer o produto na hora de comprar de novo.', [
      { text: 'Galeria', onPress: escolher('galeria') },
      { text: 'Câmera', onPress: escolher('camera') },
      { text: 'Cancelar', style: 'cancel' },
    ])
  }

  async function salvar() {
    if (!pet || !user) return
    // Confere antes de enviar a foto: um cadastro com erro não deixa arquivo solto.
    const previa = montarSuplemento(form, pet.id, hojeIso())
    if ('erro' in previa) return Alert.alert('Confira o cadastro', previa.erro)

    setSalvando(true)
    let enviada: string | null = null
    try {
      if (foto) enviada = await enviarFotoEmbalagem(user.id, pet.id, foto.uri, foto.mimeType)
      await criarSuplemento({ ...previa.registro, foto_path: enviada })
      // Os lembretes das doses seguem a lista de remédios do pet.
      await recarregar().catch(() => undefined)
      router.back()
    } catch (e) {
      if (enviada) await removerFotoEmbalagem(enviada)
      Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e)))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <HeroiOnda titulo="Novo suplemento" subtitulo={pet ? `Para ${pet.sexo === 'femea' ? 'a' : 'o'} ${pet.nome}` : undefined} />

        <View style={estilos.corpo}>
          <Pressable accessibilityRole="button" onPress={() => setLendo(true)} style={estilos.codigo}>
            <Icone nome="camera" size={20} cor={colors.black} />
            <Text style={estilos.codigoTexto}>{form.codigoBarras ? `Código ${form.codigoBarras}` : 'Ler código de barras da embalagem'}</Text>
          </Pressable>
          <LerCodigoBarras visivel={lendo} onFechar={() => setLendo(false)} onLido={aoLerCodigo} />
          <Campo rotulo="Nome do suplemento" variante="roxo" placeholder="Ex.: Ômega 3" value={form.nome} onChangeText={(nome) => mudar({ nome })} maxLength={80} />

          <Text style={estilos.secao}>Categoria</Text>
          <View style={estilos.pills} accessibilityRole="radiogroup">
            {CATEGORIAS_SUPLEMENTO.map((c) => (
              <Pilula key={c.valor} rotulo={c.rotulo} ativa={form.categoria === c.valor} onPress={() => mudar({ categoria: c.valor })} />
            ))}
          </View>

          <Campo rotulo="Dose indicada pelo veterinário" variante="amarelo" placeholder="Ex.: 1 cápsula ou 2 ml" value={form.dose} onChangeText={(dose) => mudar({ dose })} maxLength={60} />
          <Campo rotulo="Quem indicou (opcional)" placeholder="Ex.: Dra. Ana" value={form.prescritoPor} onChangeText={(prescritoPor) => mudar({ prescritoPor })} maxLength={80} />

          <Text style={estilos.secao}>Frequência</Text>
          <View style={estilos.pills} accessibilityRole="radiogroup">
            {FREQUENCIAS.map((f) => (
              <Pilula key={f.rotulo} rotulo={f.rotulo} ativa={form.frequencia === f.rotulo} onPress={() => mudar({ frequencia: f.rotulo, horarios: f.horarios })} />
            ))}
          </View>

          <Text style={estilos.secao}>Horários</Text>
          <View style={estilos.pills}>
            {form.horarios.map((hora) => (
              <Pressable
                key={hora}
                accessibilityRole="button"
                accessibilityLabel={`Horário ${hora}`}
                accessibilityHint="Toque para remover"
                onPress={() => mudar({ horarios: form.horarios.filter((h) => h !== hora) })}
                style={estilos.horario}
              >
                <Text style={estilos.horarioTexto}>{hora}</Text>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" accessibilityLabel="Adicionar horário" onPress={() => setNovoHorario('')} style={estilos.horarioMais}>
              <Text style={estilos.horarioMaisTexto}>+</Text>
            </Pressable>
          </View>

          <Text style={estilos.secao}>Duração</Text>
          <View style={estilos.pills} accessibilityRole="radiogroup">
            {DURACOES.map((d) => (
              <Pilula key={d.rotulo} rotulo={d.rotulo} ativa={form.duracaoDias === d.dias} onPress={() => mudar({ duracaoDias: d.dias })} />
            ))}
          </View>

          <View style={estilos.estoqueTopo}>
            <View style={estilos.flex}>
              <Text style={estilos.secao}>Controlar o estoque</Text>
              <Text style={estilos.ajuda}>O app baixa a cada dose dada e avisa quando estiver acabando.</Text>
            </View>
            <Interruptor ligado={form.controlarEstoque} onToggle={() => mudar({ controlarEstoque: !form.controlarEstoque })} rotulo="Controlar o estoque" />
          </View>

          {form.controlarEstoque ? (
            <>
              <View style={estilos.pills} accessibilityRole="radiogroup">
                {UNIDADES_ESTOQUE.map((u) => (
                  <Pilula key={u} rotulo={u} ativa={form.unidade === u} onPress={() => mudar({ unidade: u })} />
                ))}
              </View>
              <View style={estilos.linha}>
                <View style={estilos.flex}>
                  <Campo rotulo={`Vem na embalagem (${form.unidade})`} variante="verde" placeholder="60" keyboardType="decimal-pad" value={form.embalagem} onChangeText={(embalagem) => mudar({ embalagem })} maxLength={9} />
                </View>
                <View style={estilos.flex}>
                  <Campo rotulo="Tem agora (opcional)" variante="verde" placeholder="Embalagem cheia" keyboardType="decimal-pad" value={form.estoque} onChangeText={(estoque) => mudar({ estoque })} maxLength={9} />
                </View>
              </View>
              <View style={estilos.linha}>
                <View style={estilos.flex}>
                  <Campo rotulo={`Gasta por dose (${form.unidade})`} variante="verde" placeholder="1" keyboardType="decimal-pad" value={form.porDose} onChangeText={(porDose) => mudar({ porDose })} maxLength={9} />
                </View>
                <View style={estilos.flex}>
                  <Campo rotulo="Preço da embalagem (opcional)" variante="verde" placeholder="89,90" keyboardType="decimal-pad" value={form.preco} onChangeText={(preco) => mudar({ preco })} maxLength={10} />
                </View>
              </View>
            </>
          ) : null}

          {foto ? (
            <View style={estilos.foto}>
              <Image source={{ uri: foto.uri }} style={estilos.fotoImagem} accessibilityLabel="Foto da embalagem" />
              <View style={estilos.fotoAcoes}>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={pedirFoto}>
                  <Text style={estilos.fotoAcao}>Trocar</Text>
                </Pressable>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setFoto(null)}>
                  <Text style={[estilos.fotoAcao, estilos.fotoRemover]}>Remover</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <Tocavel accessibilityRole="button" onPress={pedirFoto} style={estilos.adicionarFoto}>
              <Icone nome="camera" size={20} />
              <Text style={estilos.adicionarFotoTexto}>Foto da embalagem (opcional)</Text>
            </Tocavel>
          )}

          <Text style={estilos.aviso}>{AVISO_SUPLEMENTO}</Text>
        </View>
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Salvar suplemento" carregando={salvando} onPress={salvar} />
      </View>

      <Modal visible={novoHorario !== null} transparent animationType="fade" onRequestClose={() => setNovoHorario(null)}>
        <KeyboardAvoidingView style={estilos.fundoModal} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={estilos.folha}>
            <Text style={estilos.folhaTitulo}>Novo horário</Text>
            <TextInput
              value={novoHorario ?? ''}
              onChangeText={(t) => setNovoHorario(mascaraHora(t))}
              maxLength={5}
              placeholder="HH:MM"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              autoFocus
              style={estilos.entradaHorario}
              accessibilityLabel="Horário"
            />
            <BotaoPrimario titulo="Adicionar" onPress={adicionarHorario} />
            <Pressable accessibilityRole="button" onPress={() => setNovoHorario(null)} hitSlop={8}>
              <Text style={estilos.cancelar}>Cancelar</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  codigo: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 18, borderRadius: 22, backgroundColor: colors.surface },
  codigoTexto: { flex: 1, fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingBottom: 130 },
  corpo: { paddingHorizontal: 20, gap: 12 },
  linha: { flexDirection: 'row', gap: 10 },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  ajuda: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 17, color: colors.textMuted },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 16, backgroundColor: colors.white },
  pillAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  pillTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pillTextoAtivo: { color: colors.white },
  horario: { borderRadius: 999, backgroundColor: colors.primary, paddingHorizontal: 22, paddingVertical: 12 },
  horarioTexto: { fontFamily: fontFamily.bold, fontSize: 17, color: colors.black },
  horarioMais: { width: 48, height: 48, borderRadius: 24, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  horarioMaisTexto: { fontFamily: fontFamily.regular, fontSize: 22, color: colors.textMuted },
  estoqueTopo: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  foto: { backgroundColor: colors.surface, borderRadius: 22, padding: 12, gap: 10 },
  fotoImagem: { width: '100%', height: 180, borderRadius: 16, backgroundColor: colors.disabled },
  fotoAcoes: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 },
  fotoAcao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  fotoRemover: { color: colors.danger },
  adicionarFoto: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 54, borderRadius: 27, backgroundColor: colors.surface },
  adicionarFotoTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
  rodape: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32, backgroundColor: colors.background },
  fundoModal: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  folha: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 36, gap: 12 },
  folhaTitulo: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
  entradaHorario: { fontFamily: fontFamily.semiBold, fontSize: 24, color: colors.black, backgroundColor: colors.primarySurface, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 12 },
  cancelar: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
})
