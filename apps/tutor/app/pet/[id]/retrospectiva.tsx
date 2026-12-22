import { useCallback, useEffect, useRef, useState } from 'react'
import { Image, PixelRatio, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ViewInstance } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../src/auth/AuthProvider'
import { Surgir } from '../../../src/components/Animacoes'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { EstadoTela } from '../../../src/components/EstadoTela'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { Icone, type NomeIcone } from '../../../src/components/Icone'
import { textoDeErro } from '../../../src/lib/erros'
import { AvatarPet } from '../../../src/pets/AvatarPet'
import { dimensoesCapturaCartao, FORMATOS_CARTAO, TEMAS_CARTAO, type FormatoCartao } from '../../../src/pets/cartaoPet'
import { CONQUISTAS } from '../../../src/pets/conquistas'
import { usePets } from '../../../src/pets/PetsProvider'
import { anoDaRota, anosRetrospectiva, carregarRetrospectiva, cartoesRetrospectiva, destaquesRetrospectiva, type RetrospectivaCarregada } from '../../../src/pets/retrospectiva'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'

const VISUAL: Record<string, { icone: NomeIcone; fundo: string }> = {
  passeios: { icone: 'pata', fundo: '#E0F1FA' },
  distancia: { icone: 'rota', fundo: '#D8F2E3' },
  tempo: { icone: 'relogio', fundo: '#FFF0C9' },
  marcos: { icone: 'coracao', fundo: '#EADCFB' },
  vacinas: { icone: 'vacina', fundo: '#D8F2E3' },
  consultas: { icone: 'cruz', fundo: '#FDE0E6' },
  doses: { icone: 'capsula', fundo: '#FDE0E6' },
  peso: { icone: 'balanca', fundo: '#FFF0C9' },
  conquistas: { icone: 'escudo', fundo: '#FFE3CC' },
}

/**
 * Retrospectiva do ano do pet: os números de um ano de cuidado em cartões e
 * uma imagem para compartilhar (Stories e Post), gerada no aparelho como o
 * cartão do pet (BUSINESS.md 5.35). Sem ranking e sem comparação com outros
 * tutores. Pet em memória ganha um texto sereno, sem tom de festa.
 */
export default function TelaRetrospectiva() {
  const { id, ano: anoRota } = useLocalSearchParams<{ id: string; ano?: string }>()
  const { pets, petsMemoria, carregando } = usePets()
  const { user } = useAuth()
  const pet = [...pets, ...petsMemoria].find((p) => p.id === id) ?? null
  const { width: larguraTela } = useWindowDimensions()
  const [anoEscolhido, setAnoEscolhido] = useState<number | null>(null)
  const [dados, setDados] = useState<(RetrospectivaCarregada & { chave: string }) | null>(null)
  const [erroCarga, setErroCarga] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)
  const [formato, setFormato] = useState<FormatoCartao>('post')
  const [fotoPronta, setFotoPronta] = useState<string | null>(null)
  const [fotoFalhou, setFotoFalhou] = useState<string | null>(null)
  const [tentativaFoto, setTentativaFoto] = useState(0)
  const [pronto, setPronto] = useState<string | null>(null)
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const imagem = useRef<ViewInstance>(null)
  const ocupado = useRef(false)
  const ciclo = useRef(0)

  const anos = anosRetrospectiva(pet ?? {})
  const ano = anoEscolhido !== null && anos.includes(anoEscolhido) ? anoEscolhido : anoDaRota(anoRota, anos)
  const petId = pet?.id ?? null
  const tutorId = user?.id ?? null
  const chave = `${petId}:${tutorId}:${ano}`

  useFocusEffect(
    useCallback(() => {
      if (!petId) return
      let vivo = true
      setErroCarga(null)
      carregarRetrospectiva(petId, tutorId, ano).then(
        (resultado) => {
          if (vivo) setDados({ ...resultado, chave: `${petId}:${tutorId}:${ano}` })
        },
        (e) => {
          if (vivo) setErroCarga(textoDeErro(e))
        },
      )
      return () => {
        vivo = false
        // Captura em andamento não termina em outra tela.
        ciclo.current++
        ocupado.current = false
        setGerando(false)
      }
      // A tentativa refaz a busca quando o tutor toca em Tentar de novo.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [petId, tutorId, ano, tentativa]),
  )

  // O avatar não avisa quando a foto chega: ela é baixada antes de liberar a captura.
  const foto = pet?.foto_url ?? null
  useEffect(() => {
    if (!foto) return
    let vivo = true
    Image.prefetch(foto).then(
      (ok) => {
        if (!vivo) return
        if (ok) setFotoPronta(foto)
        else setFotoFalhou(foto)
      },
      () => {
        if (vivo) setFotoFalhou(foto)
      },
    )
    return () => {
      vivo = false
    }
  }, [foto, tentativaFoto])

  if (carregando && !pet) {
    return (
      <View style={estilos.tela}>
        <HeroiOnda icone="brilho" titulo="Retrospectiva" />
        <EstadoTela tipo="carregando" texto="Carregando pet" />
      </View>
    )
  }
  if (!pet) {
    return (
      <View style={estilos.tela}>
        <HeroiOnda icone="brilho" titulo="Retrospectiva" />
        <EstadoTela tipo="vazio" titulo="Pet não encontrado" texto="Volte à lista de pets." acao={{ titulo: 'Voltar', onPress: () => router.back() }} />
      </View>
    )
  }

  const memoria = Boolean(pet.em_memoria)
  const nome = pet.nome.trim() || 'Meu pet'
  const de = pet.sexo === 'femea' ? 'da' : 'do'
  const atual = dados?.chave === chave ? dados : null
  const resumo = atual?.resumo ?? null
  const cartoes = resumo ? cartoesRetrospectiva(resumo) : []
  const destaques = resumo ? destaquesRetrospectiva(resumo) : []
  const conquistas = resumo ? CONQUISTAS.filter((c) => resumo.conquistas.includes(c.chave)) : []

  // Imagem: mesmas medidas e mesma captura do cartão do pet.
  const tema = TEMAS_CARTAO[memoria ? 2 : 0]
  const largura = Math.max(1, Math.min(larguraTela - 40, 420))
  const escala = largura / 360
  const vertical = formato === 'stories'
  const fator = escala * (vertical ? 1.25 : 1)
  const margem = 18 * escala
  const vao = 8 * escala
  const larguraDestaque = (largura - 2 * margem - vao) / 2
  const assinatura = JSON.stringify([chave, formato, largura, pet.borda, foto, nome, memoria, destaques, tentativaFoto])
  const fotoOk = !foto || fotoPronta === foto
  const podeGerar = pronto === assinatura && fotoOk

  async function compartilhar() {
    if (ocupado.current || !podeGerar) return
    ocupado.current = true
    setGerando(true)
    setErro(null)
    const versao = ciclo.current
    try {
      if (Platform.OS === 'web') throw new Error('Abra o PetLive no celular para gerar a imagem da retrospectiva.')
      const Sharing = await import('expo-sharing')
      if (!(await Sharing.isAvailableAsync())) throw new Error('O compartilhamento de imagens não está disponível neste aparelho.')
      const { captureRef } = await import('react-native-view-shot')
      if (versao !== ciclo.current) return
      const arquivo = await captureRef(imagem, { format: 'png', quality: 1, result: 'tmpfile', ...dimensoesCapturaCartao(formato, Platform.OS, PixelRatio.get()) })
      if (versao !== ciclo.current) return
      await Sharing.shareAsync(arquivo, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: `Retrospectiva ${de} ${nome}` })
    } catch (e) {
      if (versao === ciclo.current) setErro(e instanceof Error && !/native module|RNViewShot|ExpoSharing/i.test(e.message) ? e.message : 'Não foi possível gerar a imagem. Atualize o PetLive e tente novamente.')
    } finally {
      if (versao === ciclo.current) {
        ocupado.current = false
        setGerando(false)
      }
    }
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="brilho" subtitulo={nome} titulo={`Retrospectiva ${ano}`} tema={memoria ? 'roxo' : 'azul'} />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        {anos.length > 1 ? (
          <View style={estilos.opcoes} accessibilityRole="radiogroup" accessibilityLabel="Ano da retrospectiva">
            {anos.map((opcao) => (
              <Pressable
                key={opcao}
                accessibilityRole="radio"
                accessibilityState={{ checked: opcao === ano, disabled: gerando }}
                disabled={gerando}
                onPress={() => setAnoEscolhido(opcao)}
                style={[estilos.opcao, opcao === ano && estilos.opcaoEscolhida]}
              >
                <Text style={[estilos.opcaoTexto, opcao === ano && estilos.opcaoTextoEscolhida]}>{opcao}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={[estilos.abertura, memoria && estilos.aberturaMemoria]}>
          <AvatarPet especie={pet.especie} foto={pet.foto_url} size={112} borda={pet.borda} />
          <Text accessibilityRole="header" style={estilos.aberturaTitulo}>{memoria ? `${nome} em ${ano}` : `O ${ano} ${de} ${nome}`}</Text>
          <Text style={estilos.aberturaTexto}>
            {memoria ? 'O que ficou registrado desse ano juntos. Sem pressa.' : 'Um resumo do que vocês viveram juntos neste ano.'}
          </Text>
        </View>

        {erroCarga ? (
          <View style={estilos.bloco}>
            <Text style={estilos.aviso} accessibilityRole="alert">Não deu para montar a retrospectiva agora. {erroCarga}</Text>
            <BotaoPrimario titulo="Tentar de novo" onPress={() => setTentativa((n) => n + 1)} />
          </View>
        ) : !resumo ? (
          <EstadoTela tipo="carregando" texto="Reunindo os registros do ano" />
        ) : resumo.vazio ? (
          <View style={estilos.vazio}>
            <Text style={estilos.vazioTitulo}>{memoria ? `Não há registros de ${ano}` : `Ainda não há registros de ${ano}`}</Text>
            <Text style={estilos.vazioTexto}>
              {memoria
                ? `As lembranças ${de} ${nome} continuam guardadas na linha do tempo.`
                : `Passeios, vacinas, consultas e memórias que você registrar em ${ano} aparecem aqui.`}
            </Text>
            {memoria ? (
              <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/pet/[id]/linha-do-tempo', params: { id: pet.id } })} style={estilos.acao}>
                <Text style={estilos.link}>Abrir a linha do tempo</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <>
            <Text accessibilityRole="header" style={estilos.secao}>{memoria ? 'O que ficou do ano' : 'O ano em números'}</Text>
            <View style={estilos.grade}>
              {cartoes.map((c, i) => {
                const visual = VISUAL[c.chave] ?? VISUAL.passeios
                // O peso traz um texto comprido: ocupa a linha inteira.
                const largo = c.chave === 'peso'
                return (
                  <Surgir key={c.chave} indice={Math.min(i, 5)} style={[estilos.celula, largo && estilos.celulaLarga]}>
                    <View accessible accessibilityLabel={`${c.valor} ${c.rotulo}`} style={[estilos.cartao, { backgroundColor: memoria ? colors.surface : visual.fundo }]}>
                      <Icone nome={visual.icone} size={22} cor={memoria ? colors.premiumText : colors.black} espessura={2} />
                      <Text style={estilos.cartaoValor} numberOfLines={1} adjustsFontSizeToFit>{c.valor}</Text>
                      <Text style={estilos.cartaoRotulo}>{c.rotulo}</Text>
                    </View>
                  </Surgir>
                )
              })}
            </View>

            {conquistas.length ? (
              <View style={estilos.bloco}>
                <Text accessibilityRole="header" style={estilos.secao}>{memoria ? `Conquistas de ${ano}` : `Conquistas que chegaram em ${ano}`}</Text>
                <View style={estilos.etiquetas}>
                  {conquistas.map((c) => (
                    <View key={c.chave} style={[estilos.etiqueta, { backgroundColor: memoria ? colors.surface : c.fundo }]}>
                      <Text style={estilos.etiquetaTexto}>{c.rotulo}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {atual?.fotos.length ? (
              <View style={estilos.bloco}>
                <Text accessibilityRole="header" style={estilos.secao}>Memórias do ano</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.fotos}>
                  {atual.fotos.map((url) => (
                    <Image key={url} source={{ uri: url }} style={estilos.foto} accessibilityLabel={`Foto de uma memória ${de} ${nome}`} />
                  ))}
                </ScrollView>
                <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/pet/[id]/linha-do-tempo', params: { id: pet.id } })} style={estilos.acao}>
                  <Text style={estilos.link}>Ver a linha do tempo</Text>
                </Pressable>
              </View>
            ) : null}

            {atual?.incompleto.length ? (
              <Text style={estilos.nota}>
                {atual.incompleto.includes('passeios') ? 'Os passeios salvos neste aparelho não puderam ser lidos e ficaram fora da conta. ' : ''}
                {atual.incompleto.includes('conquistas') ? 'As conquistas não puderam ser conferidas agora.' : ''}
              </Text>
            ) : null}

            <Text accessibilityRole="header" style={estilos.secao}>Imagem para compartilhar</Text>
            <View style={estilos.opcoes} accessibilityRole="radiogroup" accessibilityLabel="Formato da imagem">
              {(Object.keys(FORMATOS_CARTAO) as FormatoCartao[]).map((opcao) => (
                <Pressable
                  key={opcao}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: formato === opcao, disabled: gerando }}
                  disabled={gerando}
                  onPress={() => setFormato(opcao)}
                  style={[estilos.opcao, formato === opcao && estilos.opcaoEscolhida]}
                >
                  <Text style={[estilos.opcaoTexto, formato === opcao && estilos.opcaoTextoEscolhida]}>{FORMATOS_CARTAO[opcao].nome} · {opcao === 'post' ? '1:1' : '9:16'}</Text>
                </Pressable>
              ))}
            </View>

            <View
              key={assinatura}
              ref={imagem}
              collapsable={false}
              onLayout={() => setPronto(assinatura)}
              style={[estilos.imagem, { width: largura, height: (largura * FORMATOS_CARTAO[formato].altura) / FORMATOS_CARTAO[formato].largura, padding: margem, gap: 10 * escala, backgroundColor: tema.fundo }]}
            >
              <Text allowFontScaling={false} style={[estilos.marca, { color: tema.tinta, fontSize: 13 * escala }]}>PetLive</Text>
              <View style={[estilos.imagemCorpo, { gap: 14 * escala }, vertical && estilos.imagemCorpoVertical]}>
                <AvatarPet especie={pet.especie} foto={pet.foto_url} size={Math.round(largura * (vertical ? 0.5 : 0.3))} borda={pet.borda} />
                <View style={[estilos.identidade, { gap: 4 * escala }, vertical && estilos.centro]}>
                  <Text allowFontScaling={false} numberOfLines={2} ellipsizeMode="tail" style={[estilos.imagemNome, { color: tema.tinta, fontSize: 26 * fator, lineHeight: 31 * fator }, vertical && estilos.textoCentro]}>{nome}</Text>
                  <Text allowFontScaling={false} numberOfLines={1} style={[estilos.imagemAno, { color: tema.tinta, fontSize: 14 * fator, lineHeight: 19 * fator }, vertical && estilos.textoCentro]}>
                    {memoria ? `${ano} · Em memória` : `Retrospectiva ${ano}`}
                  </Text>
                </View>
              </View>
              <View style={[estilos.destaques, { gap: vao }]}>
                {destaques.map((d, i) => (
                  <View
                    key={d.chave}
                    style={[estilos.destaque, { width: destaques.length % 2 === 1 && i === destaques.length - 1 ? largura - 2 * margem : larguraDestaque, backgroundColor: tema.detalhe, borderRadius: 14 * escala, paddingVertical: 7 * fator, paddingHorizontal: 10 * escala }]}
                  >
                    <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[estilos.destaqueValor, { color: tema.tinta, fontSize: 20 * fator, lineHeight: 25 * fator }]}>{d.valor}</Text>
                    <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[estilos.destaqueRotulo, { color: tema.tinta, fontSize: 10 * fator, lineHeight: 14 * fator }]}>{d.rotulo}</Text>
                  </View>
                ))}
              </View>
              <Text allowFontScaling={false} numberOfLines={1} style={[estilos.rodape, { color: tema.tinta, fontSize: 13 * escala, lineHeight: 15 * escala }]}>
                {memoria ? 'Uma história que fica.' : 'Um ano de cuidado e companhia.'}
              </Text>
            </View>

            <Text style={estilos.nota}>
              Prévia de {FORMATOS_CARTAO[formato].largura} × {FORMATOS_CARTAO[formato].altura}. A imagem leva a foto, o nome, o ano e os destaques acima. Vacinas, consultas, remédios e pesagens entram somados como cuidados registrados; peso, contatos e endereço não aparecem. No menu de compartilhar do aparelho também dá para salvar a imagem.
            </Text>
            {foto && fotoFalhou === foto && !fotoOk ? (
              <View>
                <Text accessibilityRole="alert" style={estilos.aviso}>A foto não carregou. Confira sua conexão antes de gerar a imagem.</Text>
                <Pressable accessibilityRole="button" onPress={() => { setFotoFalhou(null); setTentativaFoto((n) => n + 1) }} style={estilos.acao}>
                  <Text style={estilos.link}>Recarregar foto</Text>
                </Pressable>
              </View>
            ) : null}
            {erro ? <Text accessibilityRole="alert" style={estilos.aviso}>{erro}</Text> : null}
            <BotaoPrimario titulo="Gerar e compartilhar imagem" onPress={() => void compartilhar()} carregando={gerando} desabilitado={!podeGerar} />
          </>
        )}

        <Text style={estilos.nota}>
          {memoria
            ? 'A retrospectiva reúne o que já está guardado no PetLive. Nada aqui é comparado com outros tutores.'
            : 'A retrospectiva conta só o que foi registrado no PetLive; os passeios são os salvos neste aparelho. Não há ranking nem comparação com outros tutores.'}
        </Text>
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32, gap: 18 },
  bloco: { gap: 12 },
  centro: { alignItems: 'center' },
  textoCentro: { textAlign: 'center' },
  opcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcao: { minHeight: 44, justifyContent: 'center', borderWidth: 2, borderColor: 'transparent', borderRadius: 999, paddingHorizontal: 16, backgroundColor: colors.surface },
  opcaoEscolhida: { borderColor: colors.black },
  opcaoTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: '#566070' },
  opcaoTextoEscolhida: { color: colors.black },
  abertura: { alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 22, paddingHorizontal: 18 },
  aberturaMemoria: { backgroundColor: colors.premiumSurface, shadowOpacity: 0, elevation: 0 },
  aberturaTitulo: { fontFamily: fontFamily.bold, fontSize: 24, lineHeight: 30, letterSpacing: -0.6, color: colors.black, textAlign: 'center', marginTop: 6 },
  aberturaTexto: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: '#566070', textAlign: 'center' },
  secao: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2, color: colors.black, marginTop: 8 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  celula: { width: '48%' },
  celulaLarga: { width: '100%' },
  cartao: { flex: 1, borderRadius: 24, padding: 16, gap: 4 },
  cartaoValor: { fontFamily: fontFamily.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: colors.black, marginTop: 6 },
  cartaoRotulo: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 18, color: colors.text },
  etiquetas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  etiqueta: { borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14 },
  etiquetaTexto: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.black },
  fotos: { gap: 10 },
  foto: { width: 112, height: 112, borderRadius: 20, backgroundColor: colors.surface },
  vazio: { backgroundColor: colors.surface, borderRadius: 24, padding: 20, gap: 6 },
  vazioTitulo: { fontFamily: fontFamily.bold, fontSize: 17, color: colors.black },
  vazioTexto: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: '#566070' },
  aviso: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.danger },
  acao: { minHeight: 44, justifyContent: 'center' },
  link: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  nota: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: '#566070', backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden', padding: 18 },
  imagem: { alignSelf: 'center', borderRadius: 24, overflow: 'hidden' },
  marca: { fontFamily: fontFamily.bold, opacity: 0.7 },
  imagemCorpo: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 0 },
  imagemCorpoVertical: { flexDirection: 'column' },
  identidade: { flexShrink: 1 },
  imagemNome: { fontFamily: fontFamily.bold },
  imagemAno: { fontFamily: fontFamily.semiBold },
  destaques: { flexDirection: 'row', flexWrap: 'wrap' },
  destaque: { alignItems: 'center' },
  destaqueValor: { fontFamily: fontFamily.bold },
  destaqueRotulo: { fontFamily: fontFamily.medium },
  rodape: { fontFamily: fontFamily.regular, textAlign: 'center' },
})
