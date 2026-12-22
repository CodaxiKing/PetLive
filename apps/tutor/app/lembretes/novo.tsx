import { PILULA, Aviso, Linha, Lista, RotuloCampo, SecaoRotulo } from '../../src/components/Design'
import { useRef, useState } from 'react'
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Tocavel } from '../../src/components/Animacoes'
import { BotaoPrimario } from '../../src/components/BotaoPrimario'
import { Campo } from '../../src/components/Campo'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { Icone, type NomeIcone } from '../../src/components/Icone'
import { useAuth } from '../../src/auth/AuthProvider'
import { EscolherResponsavel } from '../../src/guarda/EscolherResponsavel'
import { podeDistribuir, rotuloResponsavel } from '../../src/guarda/permissoes'
import { useCuidadores } from '../../src/guarda/useCuidadores'
import { useLembretes } from '../../src/lembretes/LembretesProvider'
import type { Repeticao, TipoLembrete } from '../../src/lembretes/types'
import { LEMBRETE_FORM_VAZIO, PLACEHOLDER_TITULO, TIPOS } from '../../src/lembretes/types'
import { ANTECEDENCIAS_MIN, textoAntecedencias } from '../../src/notificacoes/antecedencia'
import { usePets } from '../../src/pets/PetsProvider'
import { colors } from '../../src/theme/colors'
import { fontFamily } from '../../src/theme/typography'

/** Cartões da primeira etapa (protótipo NovoLembrete). */
type Escolha = {
  chave: string
  rotulo: string
  icone: NomeIcone
  fundo: string
  /** Tipo do lembrete; sem tipo, abre o formulário próprio (vacina, remédio, peso). */
  tipo?: TipoLembrete
}

const ESCOLHAS: Escolha[] = [
  { chave: 'vacina', rotulo: 'Vacina', icone: 'vacina', fundo: '#EADCFB' },
  { chave: 'remedio', rotulo: 'Remédio', icone: 'capsula', fundo: '#FFF0C9' },
  { chave: 'vermifugo', rotulo: 'Vermífugo e antipulgas', icone: 'relogio', fundo: '#D8F2E3', tipo: 'vermifugo' },
  { chave: 'consulta', rotulo: 'Consulta', icone: 'cruz', fundo: '#E0F1FA', tipo: 'consulta' },
  { chave: 'banho', rotulo: 'Banho e tosa', icone: 'gota', fundo: '#FDE0E6', tipo: 'banho_tosa' },
  { chave: 'peso', rotulo: 'Pesar o pet', icone: 'balanca', fundo: '#F3F5F8' },
]

const REPETIR: { valor: Repeticao; rotulo: string; intervalo?: string }[] = [
  { valor: 'nao', rotulo: 'Não repetir' },
  { valor: 'mensal', rotulo: 'Todo mês' },
  { valor: 'customizado', rotulo: 'A cada 15 dias', intervalo: '15' },
  { valor: 'semanal', rotulo: 'Toda semana' },
  { valor: 'anual', rotulo: 'Todo ano' },
  { valor: 'diario', rotulo: 'Todo dia' },
]


/**
 * Novo lembrete (protótipos NovoLembrete e Lembrete; board P0 "Novo
 * lembrete: escolha do tipo" e P1 "Lembrete personalizado"): primeiro o
 * tipo em cartões; vacina, remédio e peso vão para os formulários próprios;
 * os demais seguem para título, pet, data, hora, repetição e aviso.
 */
export default function NovoLembrete() {
  const { criarLembrete, salvando, erro } = useLembretes()
  const { user } = useAuth()
  const { pets, petAtivo } = usePets()
  // Aberto pelo painel de uma condição: já vem com o pet, o título e o vínculo.
  const { pet: petParam, titulo: tituloParam, condicao: condicaoParam } = useLocalSearchParams<{ pet?: string; titulo?: string; condicao?: string }>()
  const petDaCondicao = condicaoParam && petParam ? petParam : null
  const [etapa, setEtapa] = useState<'tipo' | 'detalhes'>(petDaCondicao ? 'detalhes' : 'tipo')
  const [escolha, setEscolha] = useState<Escolha | null>(null)
  const [form, setForm] = useState({ ...LEMBRETE_FORM_VAZIO, pet_id: petDaCondicao ?? petAtivo?.id ?? null, titulo: petDaCondicao ? (tituloParam ?? '') : '' })
  const [escolhendoPet, setEscolhendoPet] = useState(false)
  const horaEditada = useRef(false)


  const alterar = <K extends keyof typeof form>(campo: K, valor: (typeof form)[K]) =>
    setForm((atual) => ({ ...atual, [campo]: valor }))

  const pet = form.pet_id ? (pets.find((p) => p.id === form.pet_id) ?? null) : null
  const cuidadores = useCuidadores(form.pet_id ? [form.pet_id] : [])[form.pet_id ?? '']
  const [escolhendoQuem, setEscolhendoQuem] = useState(false)
  // O erro do provedor pode ser de antes desta tela: só aparece depois de tentar salvar.
  const [tentou, setTentou] = useState(false)

  function continuar(alvo: Escolha | 'outro') {
    if (alvo === 'outro') {
      alterar('tipo', 'outro')
      setEtapa('detalhes')
      return
    }
    if (!alvo.tipo) {
      const petId = pet?.id ?? pets[0]?.id
      if (!petId) {
        Alert.alert('Cadastre um pet', 'Vacina, remédio e peso ficam no cadastro do pet.')
        return
      }
      const destino =
        alvo.chave === 'vacina' ? '/pet/[id]/vacina/nova' : alvo.chave === 'remedio' ? '/pet/[id]/remedio/novo' : '/pet/[id]/peso'
      router.replace({ pathname: destino, params: { id: petId } })
      return
    }
    alterar('tipo', alvo.tipo)
    setEtapa('detalhes')
  }

  const salvar = async () => {
    if (!form.titulo.trim()) {
      Alert.alert('Falta o título', 'Dê um nome ao lembrete (ex.: Banho e tosa).')
      return
    }
    if (!form.data.trim()) {
      Alert.alert('Falta a data', 'Informe quando acontece (DD/MM/AAAA).')
      return
    }
    if (form.repetir === 'customizado' && !(Number(form.intervalo_dias) > 0)) {
      Alert.alert('Falta o intervalo', 'Informe a cada quantos dias repete.')
      return
    }
    setTentou(true)
    // Trocou o pet: o lembrete vale, mas deixa de pertencer à condição.
    const lembrete = await criarLembrete({ ...form, condicao_id: petDaCondicao && form.pet_id === petDaCondicao ? condicaoParam : null })
    if (lembrete) router.back()
  }

  const seletorPet = (
    <Modal visible={escolhendoPet} transparent animationType="fade" onRequestClose={() => setEscolhendoPet(false)}>
      <Pressable style={estilos.fundoModal} onPress={() => setEscolhendoPet(false)} accessibilityLabel="Fechar">
        <View style={estilos.folha}>
          <Text style={estilos.folhaTitulo}>Para qual pet?</Text>
          {[null, ...pets].map((p) => (
            <Pressable
              key={p?.id ?? 'todos'}
              accessibilityRole="button"
              onPress={() => {
                // Cada pet tem as próprias pessoas: trocou o pet, escolhe de novo.
                setForm((atual) => ({ ...atual, pet_id: p?.id ?? null, responsavel_id: null }))
                setEscolhendoPet(false)
              }}
              style={[estilos.opcaoPet, form.pet_id === (p?.id ?? null) && estilos.opcaoPetAtiva]}
            >
              <Text style={estilos.opcaoPetTexto}>{p?.nome ?? 'Todos os pets'}</Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  )

  if (etapa === 'tipo') {
    return (
      <View style={estilos.tela}>
        <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
          <HeroiOnda icone="sino" subtitulo="O que você quer lembrar?" titulo="Novo lembrete" />

          <View style={estilos.corpo}>
            <Lista>
              <Linha icone="pata" titulo={pet?.nome ?? 'Todos os pets'} sub="Para quem é" onPress={() => setEscolhendoPet(true)} />
            </Lista>
            <SecaoRotulo texto="Tipo de lembrete" />
            <View style={estilos.grade}>
              {ESCOLHAS.map((item) => {
                const ativo = escolha?.chave === item.chave
                return (
                  <Tocavel
                    key={item.chave}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: ativo }}
                    onPress={() => setEscolha(item)}
                    estiloExterno={estilos.cartaoTipoLugar}
                    style={[estilos.cartaoTipo, { backgroundColor: item.fundo }, ativo && estilos.cartaoTipoAtivo]}
                  >
                    <View style={estilos.cartaoIcone}>
                      <Icone nome={item.icone} size={20} />
                    </View>
                    <Text style={estilos.cartaoTexto}>{item.rotulo}</Text>
                  </Tocavel>
                )
              })}
            </View>
            <Pressable accessibilityRole="button" onPress={() => continuar('outro')} style={estilos.outro}>
              <Text style={estilos.outroTexto}>+ Outro lembrete (ração, escova, passeio)</Text>
            </Pressable>
          </View>
        </ScrollView>

        <View style={estilos.rodape}>
          <BotaoPrimario
            titulo={escolha ? `Continuar com ${escolha.rotulo.toLowerCase()}` : 'Escolha um tipo'}
            desabilitado={!escolha}
            onPress={() => escolha && continuar(escolha)}
          />
        </View>
        {seletorPet}
      </View>
    )
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={estilos.conteudo}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <HeroiOnda icone="sino" subtitulo="O que você quer lembrar?" titulo="Novo lembrete" />

        <View style={estilos.corpo}>
          <RotuloCampo texto="Tipo" />
          <View style={estilos.pillsQuebra}>
            {TIPOS.map((tipo) => {
              const ativa = form.tipo === tipo.valor
              return (
                <Pressable
                  key={tipo.valor}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: ativa }}
                  onPress={() => alterar('tipo', tipo.valor)}
                  style={[estilos.pill, ativa && estilos.pillAtiva]}
                >
                  <Text style={[estilos.pillTexto, ativa && estilos.pillTextoAtivo]}>{tipo.rotulo}</Text>
                </Pressable>
              )
            })}
          </View>

          <Campo
            rotulo="Título"
            placeholder={PLACEHOLDER_TITULO[form.tipo]}
            value={form.titulo}
            onChangeText={(v) => alterar('titulo', v)}
          />

          <Lista>
            <Linha icone="pata" titulo={pet?.nome ?? 'Todos os pets'} sub="Para quem é" onPress={() => setEscolhendoPet(true)} rotuloAcessivel={`Lembrete para ${pet?.nome ?? 'todos os pets'}`} />
            {pet && podeDistribuir(cuidadores) ? (
              <Linha icone="pessoas" titulo={rotuloResponsavel(form.responsavel_id, user?.id, cuidadores) ?? 'Ninguém em especial'} sub="Quem faz" onPress={() => setEscolhendoQuem(true)} />
            ) : null}
          </Lista>

          <View style={estilos.linha}>
            <View style={estilos.flex}>
              <Campo
                rotulo="Data"
                mascara="data"
                placeholder="dd/mm/aaaa"
                value={form.data}
                onChangeText={(v) => alterar('data', v)}
              />
            </View>
            <View style={estilos.flex}>
              <Campo
                rotulo="Hora"
                mascara="hora"
                placeholder="09:00"
                value={form.hora}
                onChangeText={(v) => {
                  horaEditada.current = true
                  alterar('hora', v)
                }}
              />
            </View>
          </View>

          <RotuloCampo texto="Repetir" />
          <View style={estilos.pillsQuebra}>
            {REPETIR.map((opcao) => {
              const ativa =
                form.repetir === opcao.valor && (opcao.valor !== 'customizado' || form.intervalo_dias === opcao.intervalo)
              return (
                <Pressable
                  key={opcao.rotulo}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: ativa }}
                  onPress={() => {
                    alterar('repetir', opcao.valor)
                    alterar('intervalo_dias', opcao.intervalo ?? '')
                  }}
                  style={[estilos.pill, ativa && estilos.pillAtiva]}
                >
                  <Text style={[estilos.pillTexto, ativa && estilos.pillTextoAtivo]}>{opcao.rotulo}</Text>
                </Pressable>
              )
            })}
          </View>

          <Aviso tom="azul" icone="sino" titulo={`Aviso: ${textoAntecedencias(ANTECEDENCIAS_MIN[form.tipo]).toLowerCase()}`} sub={form.responsavel_id && form.responsavel_id !== user?.id ? 'A pessoa escolhida recebe uma notificação no celular.' : 'Você recebe uma notificação no celular.'} />
          {tentou && erro ? <Text style={estilos.erro} accessibilityRole="alert">{erro}</Text> : null}
        </View>
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario
          titulo="Criar lembrete"
          icone={<Text style={estilos.check}>✓</Text>}
          onPress={salvar}
          carregando={salvando}
        />
      </View>
      {seletorPet}
      <EscolherResponsavel
        visivel={escolhendoQuem}
        cuidadores={cuidadores}
        atual={form.responsavel_id}
        onEscolher={(id) => alterar('responsavel_id', id)}
        onFechar={() => setEscolhendoQuem(false)}
      />
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingBottom: 130 },
  corpo: { paddingHorizontal: 20, gap: 12 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cartaoTipoLugar: { width: '48%', flexGrow: 1 },
  cartaoTipo: {
    height: 92,
    borderRadius: 26,
    padding: 14,
    justifyContent: 'space-between',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  cartaoTipoAtivo: { borderColor: colors.black },
  cartaoIcone: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartaoTexto: { fontSize: 15, lineHeight: 19, fontFamily: fontFamily.bold, color: colors.black },
  outro: {
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outroTexto: { fontSize: 14, fontFamily: fontFamily.medium, color: colors.textMuted },
  pillsQuebra: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: PILULA.base,
  pillAtiva: PILULA.ativa,
  pillTexto: PILULA.texto,
  pillTextoAtivo: PILULA.textoAtivo,
  linha: { flexDirection: 'row', gap: 10 },
  erro: { fontSize: 13, lineHeight: 18, fontFamily: fontFamily.medium, color: colors.danger },
  check: { fontSize: 20, fontFamily: fontFamily.bold, color: colors.black },
  rodape: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 32,
    backgroundColor: colors.background,
  },
  fundoModal: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  folha: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    paddingBottom: 36,
    gap: 8,
  },
  folhaTitulo: { fontSize: 18, fontFamily: fontFamily.bold, color: colors.black, marginBottom: 4 },
  opcaoPet: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18 },
  opcaoPetAtiva: { backgroundColor: colors.primarySurface },
  opcaoPetTexto: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.black },
})
