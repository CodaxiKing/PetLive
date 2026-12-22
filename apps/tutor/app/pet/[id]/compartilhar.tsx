import { Icone } from '../../../src/components/Icone'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../src/auth/AuthProvider'
import { Tocavel } from '../../../src/components/Animacoes'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { ControleSegmentado } from '../../../src/components/ControleSegmentado'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { Apoio, Aviso, BotaoLinha, Linha, Lista, SecaoRotulo } from '../../../src/components/Design'
import { Interruptor } from '../../../src/components/Interruptor'
import { mensagemDeErro } from '../../../src/lib/cacheOffline'
import { useRecurso } from '../../../src/lib/configApp'
import { mascaraTelefone } from '../../../src/lib/mascaras'
import { supabase } from '../../../src/lib/supabase'
import {
  cancelarLink,
  gerarLink,
  linksAtivos,
  mensagemLink,
  PRAZOS,
  quando,
  SECOES,
  type LinkCarteirinha,
  type Secao,
} from '../../../src/pets/linkCarteirinha'
import { usePets } from '../../../src/pets/PetsProvider'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'
import { textoDeErro } from '../../../src/lib/erros'

/** Seções com texto que o tutor escreve aqui mesmo, se ainda não escreveu. */
type Texto = 'alergias' | 'veterinario' | 'observacoes' | 'telefone'
const DICAS: Record<Texto, string> = {
  alergias: 'Ex.: frango, dipirona. Sem doenças crônicas.',
  veterinario: 'Ex.: Dra. Ana · Clínica Vida Pet · (21) 99999-0000',
  observacoes: 'Ex.: tem medo de trovão, come 2 vezes ao dia.',
  telefone: '(21) 99999-0000',
}

/**
 * O que incluir ao compartilhar (protótipo CompartilharSecoes): o tutor
 * escolhe os 8 itens, o prazo do link, e o app abre o menu de compartilhar
 * do sistema com a mensagem e o link. A escolha vale só para aquele envio.
 */
export default function TelaCompartilhar() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets, recarregar } = usePets()
  const { user } = useAuth()
  const pet = pets.find((p) => p.id === id) ?? null
  const linkLigado = useRecurso('carteirinha_link')

  const [ligadas, setLigadas] = useState<Set<Secao>>(() => new Set(SECOES.filter((s) => s.padrao).map((s) => s.chave)))
  const [textos, setTextos] = useState<Record<Texto, string>>({ alergias: '', veterinario: '', observacoes: '', telefone: '' })
  const [prazo, setPrazo] = useState(1)
  const [links, setLinks] = useState<LinkCarteirinha[]>([])
  const [enviando, setEnviando] = useState(false)

  // Textos já salvos: do pet e o telefone do perfil.
  useEffect(() => {
    if (!pet || !user) return
    let vivo = true
    supabase
      .from('profiles')
      .select('telefone')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!vivo) return
        setTextos({
          alergias: pet.alergias ?? '',
          veterinario: pet.veterinario ?? '',
          observacoes: pet.observacoes ?? '',
          telefone: data?.telefone ?? '',
        })
      })
    return () => {
      vivo = false
    }
  }, [pet, user])

  const carregarLinks = useCallback(() => {
    if (!id) return
    linksAtivos(id).then(setLinks, () => setLinks([]))
  }, [id])
  useFocusEffect(carregarLinks)

  if (!pet) {
    return (
      <View style={[estilos.tela, estilos.centro]}>
        <ActivityIndicator color={colors.primaryDeep} />
      </View>
    )
  }

  function alternar(chave: Secao) {
    setLigadas((atual) => {
      const nova = new Set(atual)
      if (nova.has(chave)) nova.delete(chave)
      else nova.add(chave)
      return nova
    })
  }

  async function continuar() {
    if (!pet) return
    setEnviando(true)
    try {
      // Guarda o que o tutor escreveu: vale para os próximos envios e para a carteirinha.
      const doPet = {
        alergias: textos.alergias.trim() || null,
        veterinario: textos.veterinario.trim() || null,
        observacoes: textos.observacoes.trim() || null,
      }
      if (doPet.alergias !== (pet.alergias ?? null) || doPet.veterinario !== (pet.veterinario ?? null) || doPet.observacoes !== (pet.observacoes ?? null)) {
        const { error } = await supabase.from('pets').update(doPet).eq('id', pet.id)
        if (error) throw new Error(error.message)
        recarregar().catch(() => undefined)
      }
      if (user && ligadas.has('telefone')) {
        const { error } = await supabase.from('profiles').update({ telefone: textos.telefone.trim() || null }).eq('id', user.id)
        if (error) throw new Error(error.message)
      }
      const link = await gerarLink(pet.id, [...ligadas], PRAZOS[prazo])
      carregarLinks()
      await Share.share({ title: `Carteirinha de ${pet.nome}`, message: mensagemLink(pet.nome, link.codigo, link.expira_em) })
    } catch (e) {
      Alert.alert('Não deu para gerar o link', mensagemDeErro(textoDeErro(e)))
    } finally {
      setEnviando(false)
    }
  }

  function cancelar(link: LinkCarteirinha) {
    Alert.alert('Cancelar este link?', 'Quem tiver o link deixa de ver a carteirinha na hora.', [
      { text: 'Manter', style: 'cancel' },
      {
        text: 'Cancelar link',
        style: 'destructive',
        onPress: () => cancelarLink(link.id).then(carregarLinks, (e: unknown) => Alert.alert('Não deu para cancelar', textoDeErro(e, 'Tente de novo.'))),
      },
    ])
  }

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda icone="compartilhar" titulo={`Compartilhar ${pet.sexo === 'femea' ? 'a' : 'o'} ${pet.nome}`} subtitulo="Escolha o que mostrar" />

      <ScrollView style={estilos.flex} contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!linkLigado ? <Aviso titulo="Envio por link pausado" sub="Tente de novo mais tarde." tom="atencao" /> : null}

        <View style={estilos.grade}>
          <Tocavel accessibilityRole="button" accessibilityLabel="Ficha de emergência: Para clínica ou hotel, com prazo e QR" onPress={() => router.push(`/pet/${pet.id}/ficha`)} estiloExterno={estilos.celula} style={[estilos.bloco, { backgroundColor: colors.dangerSurface }]}>
            <Icone nome="socorro" size={24} cor={colors.emergency} espessura={2.2} />
            <Text style={estilos.itemTitulo}>Ficha de emergência</Text>
            <Text style={estilos.itemDescricao}>Para clínica ou hotel, com prazo e QR</Text>
          </Tocavel>
          <Tocavel accessibilityRole="button" accessibilityLabel="Cuidador temporário: Acesso com prazo" onPress={() => router.push(`/pet/${pet.id}/cuidador`)} estiloExterno={estilos.celula} style={[estilos.bloco, { backgroundColor: colors.primarySurface }]}>
            <Icone nome="pessoas" size={24} cor={colors.primaryDeep} espessura={2.2} />
            <Text style={estilos.itemTitulo}>Cuidador temporário</Text>
            <Text style={estilos.itemDescricao}>Acesso com prazo</Text>
          </Tocavel>
          <Tocavel accessibilityRole="button" accessibilityLabel="Cartão do pet: Imagem para as redes" onPress={() => router.push({ pathname: '/pet/[id]/cartao', params: { id: pet.id } })} estiloExterno={estilos.celula} style={[estilos.bloco, { backgroundColor: colors.premiumSurface }]}>
            <Icone nome="imagem" size={24} cor={colors.premiumText} espessura={2.2} />
            <Text style={estilos.itemTitulo}>Cartão do pet</Text>
            <Text style={estilos.itemDescricao}>Imagem para as redes</Text>
          </Tocavel>
          {pet.tutor_id === user?.id ? (
          <Tocavel accessibilityRole="button" accessibilityLabel="Família: Cuidar junto com outra conta" onPress={() => router.push('/guarda')} estiloExterno={estilos.celula} style={[estilos.bloco, { backgroundColor: colors.successSurface }]}>
            <Icone nome="coracao" size={24} cor={colors.successText} espessura={2.2} />
            <Text style={estilos.itemTitulo}>Família</Text>
            <Text style={estilos.itemDescricao}>Cuidar junto com outra conta</Text>
          </Tocavel>
          ) : null}
        </View>

        <SecaoRotulo texto={`Link da carteirinha · ${ligadas.size} de ${SECOES.length} itens`} />
        <Text style={estilos.intro}>Quem receber o link vê só o que estiver ligado.</Text>

        <View style={estilos.lista}>
        {SECOES.map((s, i) => {
          const ligado = ligadas.has(s.chave)
          const texto = s.chave in DICAS ? (s.chave as Texto) : null
          return (
            <View key={s.chave} style={[estilos.item, i > 0 && estilos.divisoria]}>
              <View style={estilos.itemLinha}>
                <View style={estilos.flex}>
                  <Text style={estilos.itemTitulo}>{s.titulo}</Text>
                  <Text style={estilos.itemDescricao}>{s.descricao}</Text>
                </View>
                <Interruptor ligado={ligado} rotulo={s.titulo} onToggle={() => alternar(s.chave)} />
              </View>
              {ligado && texto === 'alergias' ? (
                <Tocavel accessibilityRole="button" onPress={() => router.push({ pathname: '/pet/[id]/saude/alergias', params: { id: pet.id } })}>
                  <Text style={estilos.itemDescricao}>O perfil de alergias já vai junto; toque para abrir. Abaixo, escreva o que mais quiser informar.</Text>
                </Tocavel>
              ) : null}
              {ligado && texto ? (
                <TextInput
                  value={textos[texto]}
                  onChangeText={(v) => setTextos((t) => ({ ...t, [texto]: texto === 'telefone' ? mascaraTelefone(v) : v }))}
                  placeholder={DICAS[texto]}
                  placeholderTextColor={colors.textMuted}
                  accessibilityLabel={s.titulo}
                  keyboardType={texto === 'telefone' ? 'phone-pad' : 'default'}
                  multiline={texto !== 'telefone'}
                  maxLength={texto === 'observacoes' ? 1000 : texto === 'alergias' ? 500 : 300}
                  style={estilos.itemCampo}
                />
              ) : null}
            </View>
          )
        })}
        </View>

        <SecaoRotulo texto="O link vale por" />
        <ControleSegmentado opcoes={PRAZOS.map((h) => `${h} horas`)} ativo={prazo} onSelecionar={setPrazo} />
        <Apoio texto="Abre no navegador, sem login. Você pode cancelar quando quiser e vê quantas vezes foi aberto." />

        {links.length > 0 ? (
          <>
            <SecaoRotulo texto="Links ativos" />
            <Lista>
              {links.map((l) => (
                <Linha
                  key={l.id}
                  titulo={`Vale até ${quando(l.expira_em)}`}
                  sub={l.aberturas === 0 ? 'Ainda não foi aberto' : `Aberto ${l.aberturas} ${l.aberturas === 1 ? 'vez' : 'vezes'}, a última ${quando(l.ultima_abertura_em ?? l.criado_em)}`}
                  icone="compartilhar"
                  tom="azul"
                  direita={<BotaoLinha texto="Cancelar" onPress={() => cancelar(l)} />}
                />
              ))}
            </Lista>
          </>
        ) : null}
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Enviar o link da carteirinha" carregando={enviando} desabilitado={!linkLigado} onPress={continuar} />
      </View>
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  celula: { flexBasis: '46%', flexGrow: 1 },
  bloco: { flex: 1, minHeight: 124, borderRadius: 24, padding: 16, gap: 4 },
  tela: { flex: 1, backgroundColor: colors.background },
  centro: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, gap: 12 },
  intro: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: -4, marginLeft: 4 },
  lista: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 16 },
  item: { paddingVertical: 12, gap: 10 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  itemLinha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemTitulo: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  itemDescricao: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.textMuted },
  itemCampo: {
    backgroundColor: colors.background,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: fontFamily.medium,
    fontSize: 14,
    color: colors.black,
  },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
})
