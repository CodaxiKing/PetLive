import { PILULA } from '../../src/components/Design'
import { useState } from 'react'
import { ActivityIndicator, Alert, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Phone } from 'phosphor-react-native/src/icons/Phone'
import { Warning } from 'phosphor-react-native/src/icons/Warning'
import { WhatsappLogo } from 'phosphor-react-native/src/icons/WhatsappLogo'
import { Tocavel } from '../../src/components/Animacoes'
import { BotaoPrimario } from '../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { mensagemDeErro } from '../../src/lib/cacheOffline'
import { useRecurso } from '../../src/lib/configApp'
import { ligarPara } from '../../src/mapa/acoes'
import { AvatarPet } from '../../src/pets/AvatarPet'
import { abrirWhatsAppComTexto, ehCelular, ITENS_FICHA, mensagemFicha, resumoPet, secoesFicha } from '../../src/pets/fichaEmergencia'
import { FolhaQR } from '../../src/pets/FolhaQR'
import { gerarLink, urlFicha, type OrigemLink } from '../../src/pets/linkCarteirinha'
import { usePets } from '../../src/pets/PetsProvider'
import { PedirTelefone } from '../../src/perfil/PedirTelefone'
import { colors } from '../../src/theme/colors'
import { fontFamily } from '../../src/theme/typography'
import { textoDeErro } from '../../src/lib/erros'

const AMARELO = '#FFF0C9'
const HORAS = 24
// Para a clínica vai tudo: alergias, remédios, vacinas e peso, veterinário e telefone.
const TUDO = new Set(ITENS_FICHA.map((i) => i.chave))

/**
 * Enviar a ficha à clínica (protótipo EnviarFichaClinica): abre o WhatsApp
 * da clínica com a mensagem e o link. O número vem do mapa e não é guardado;
 * fica registrado só o lugar e o canal. Quem envia é o tutor, no WhatsApp dele.
 */
export default function TelaEnviarFicha() {
  const { lugar, nome, telefone } = useLocalSearchParams<{ lugar?: string; nome?: string; telefone?: string }>()
  const { pets, petAtivo, definirPetAtivo } = usePets()
  const ligado = useRecurso('carteirinha_link')
  const pet = petAtivo ?? pets[0] ?? null
  const [enviando, setEnviando] = useState<OrigemLink['canal'] | null>(null)
  const [qr, setQr] = useState<{ codigo: string; expira_em: string } | null>(null)
  const celular = telefone ? ehCelular(telefone) : false

  if (!pet) {
    return (
      <View style={estilos.tela}>
        <HeroiOnda icone="compartilhar" subtitulo={nome} titulo="Enviar a ficha" />
        <View style={estilos.vazio}>
          <Text style={estilos.vazioTexto}>Cadastre um pet para enviar a ficha de emergência.</Text>
          <BotaoPrimario titulo="Cadastrar pet" onPress={() => router.push('/pet/novo')} />
        </View>
      </View>
    )
  }

  async function enviar(canal: NonNullable<OrigemLink['canal']>) {
    if (!pet) return
    setEnviando(canal)
    try {
      const link = await gerarLink(pet.id, secoesFicha(TUDO), HORAS, { tipo: 'emergencia', lugar: lugar ?? null, canal })
      const mensagem = mensagemFicha(pet, link.codigo, HORAS)
      if (canal === 'whatsapp') await abrirWhatsAppComTexto(mensagem, celular ? telefone : null)
      else if (canal === 'qr') setQr(link)
      else await Share.share({ message: urlFicha(link.codigo) })
    } catch (e) {
      Alert.alert('Não deu para gerar a ficha', mensagemDeErro(textoDeErro(e)))
    } finally {
      setEnviando(null)
    }
  }

  const previa = mensagemFicha(pet, 'codigo', HORAS).replace(urlFicha('codigo'), urlFicha('…').replace(/^https?:\/\//, ''))

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="compartilhar" subtitulo={nome} titulo="Enviar a ficha" />
      <ScrollView style={estilos.flex} contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        {telefone ? (
          <>
            <View style={estilos.cartao}>
              <View style={[estilos.cartaoIcone, { backgroundColor: celular ? colors.successSurface : AMARELO }]}>
                {celular ? <WhatsappLogo size={22} color={colors.successText} /> : <Phone size={22} color="#8A6414" />}
              </View>
              <View style={estilos.flex}>
                <Text style={estilos.cartaoValor}>{celular ? 'WhatsApp da clínica' : 'Telefone da clínica'}</Text>
                <Text style={estilos.cartaoRotulo}>{telefone} · número do mapa</Text>
              </View>
            </View>
            <View style={estilos.alerta}>
              <Warning size={18} color="#8A6414" />
              <Text style={estilos.alertaTexto}>
              {celular
                ? 'Confira o número antes de enviar. Ele vem do mapa e pode estar desatualizado.'
                : 'Este número parece ser fixo e pode não ter WhatsApp. Você escolhe o contato na hora de enviar, ou liga para a clínica.'}
              </Text>
            </View>
          </>
        ) : null}

        {pets.length > 1 ? (
          <View style={estilos.pets}>
            {pets.map((p) => (
              <Tocavel
                key={p.id}
                accessibilityRole="button"
                accessibilityState={{ selected: p.id === pet.id }}
                onPress={() => definirPetAtivo(p.id)}
                style={[estilos.petChip, p.id === pet.id && estilos.petChipAtivo]}
              >
                <Text style={[estilos.petChipTexto, p.id === pet.id && estilos.petChipTextoAtivo]}>{p.nome}</Text>
              </Tocavel>
            ))}
          </View>
        ) : null}

        <View style={estilos.cartao}>
          <View style={estilos.avatar}>
            <AvatarPet especie={pet.especie} foto={pet.foto_url} size={44} borda={pet.borda} />
          </View>
          <View style={estilos.flex}>
            <Text style={estilos.cartaoValor}>{pet.nome}</Text>
            <Text style={estilos.cartaoRotulo}>{resumoPet(pet).slice(pet.nome.length + 3)}</Text>
          </View>
        </View>

        <PedirTelefone motivo="Vai na ficha, para a clínica falar com você." />

        <Text style={estilos.secao}>Mensagem</Text>
        <Text style={estilos.balao}>{previa}</Text>
        <View style={estilos.inclui}>
          {['Alergias', 'Remédios', 'Vacinas', 'Peso'].map((c) => (
            <Text key={c} style={estilos.chip}>{c}</Text>
          ))}
          <Tocavel accessibilityRole="link" accessibilityLabel="Mudar o que vai na ficha" onPress={() => router.push(`/pet/${pet.id}/ficha`)}>
            <Text style={estilos.mudar}>Mudar</Text>
          </Tocavel>
        </View>
        <Text style={estilos.aviso}>O link vale por {HORAS} h e você pode cancelar quando quiser.</Text>
        {!ligado ? <Text style={estilos.pausado}>O envio por link está pausado agora. Ligue para a clínica.</Text> : null}
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario
          titulo="Enviar pelo WhatsApp"
          carregando={enviando === 'whatsapp'}
          desabilitado={!ligado || enviando !== null}
          icone={<WhatsappLogo size={20} />}
          onPress={() => enviar('whatsapp')}
        />
        <View style={estilos.linha}>
          <Tocavel accessibilityRole="button" disabled={!ligado || enviando !== null} onPress={() => enviar('copiar')} estiloExterno={estilos.flex} style={estilos.secundario}>
            {enviando === 'copiar' ? <ActivityIndicator color={colors.black} /> : <Text style={estilos.secundarioTexto}>Copiar link</Text>}
          </Tocavel>
          <Tocavel accessibilityRole="button" disabled={!ligado || enviando !== null} onPress={() => enviar('qr')} estiloExterno={estilos.flex} style={estilos.secundario}>
            {enviando === 'qr' ? <ActivityIndicator color={colors.black} /> : <Text style={estilos.secundarioTexto}>Mostrar QR</Text>}
          </Tocavel>
        </View>
        {telefone && !celular ? (
          <Tocavel accessibilityRole="button" onPress={() => ligarPara(telefone)} style={estilos.secundario}>
            <Text style={estilos.secundarioTexto}>Ligar para a clínica</Text>
          </Tocavel>
        ) : null}
      </View>

      <FolhaQR link={qr} nomePet={pet.nome} onFechar={() => setQr(null)} />
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  vazio: { padding: 24, gap: 16 },
  vazioTexto: { fontFamily: fontFamily.regular, fontSize: 15, color: colors.textMuted },
  cartao: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, padding: 14, backgroundColor: colors.surface },
  cartaoIcone: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.background },
  cartaoRotulo: { fontFamily: fontFamily.regular, fontSize: 14, color: colors.textMuted },
  cartaoValor: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  alerta: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: AMARELO, borderRadius: 20, padding: 14 },
  alertaTexto: { flex: 1, fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 19, color: '#8A6414' },
  pets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  petChip: PILULA.base,
  petChipAtivo: PILULA.ativa,
  petChipTexto: PILULA.texto,
  petChipTextoAtivo: PILULA.textoAtivo,
  secao: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2, color: colors.black, marginTop: 8 },
  balao: {
    fontFamily: fontFamily.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.black,
    backgroundColor: '#DCF7C9',
    borderRadius: 22,
    borderBottomRightRadius: 6,
    overflow: 'hidden',
    padding: 16,
    marginLeft: 20,
  },
  inclui: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  chip: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    color: '#A3324F',
    backgroundColor: '#FDE0E6',
    borderRadius: 999,
    overflow: 'hidden',
    paddingVertical: 5,
    paddingHorizontal: 12,
  },
  mudar: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep, paddingHorizontal: 6 },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, paddingHorizontal: 4 },
  pausado: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    color: '#8A6414',
    backgroundColor: '#FFF0C9',
    borderRadius: 16,
    overflow: 'hidden',
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, gap: 10 },
  linha: { flexDirection: 'row', gap: 10 },
  secundario: { height: 50, borderRadius: 25, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  secundarioTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
})
