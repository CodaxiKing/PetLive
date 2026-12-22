import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../src/auth/AuthProvider'
import { Surgir } from '../../../src/components/Animacoes'
import { alturaRodape, Apoio, Aviso, Etiqueta, Linha, Lista, RodapeFixo, SecaoRotulo, TextoFim } from '../../../src/components/Design'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { convidarPremium } from '../../../src/premium/convite'
import { molduraDaBorda } from '../../../src/pets/bordas'
import { supabase } from '../../../src/lib/supabase'
import { usePlano } from '../../../src/lib/plano'
import { abrirPdf, compartilharPdf } from '../../../src/lib/pdf'
import { formatarMicrochip } from '../../../src/pets/microchip'
import { AvatarPet } from '../../../src/pets/AvatarPet'
import { camposPdf, camposPdfIniciais, htmlCarteirinha } from '../../../src/pets/carteirinhaPdf'
import {
  proximaVacina,
  remediosEmUso,
  textoProximaVacina,
} from '../../../src/pets/carteirinha'
import { usePets } from '../../../src/pets/PetsProvider'
import { idadeEmAnos } from '../../../src/pets/types'
import { progressoDias } from '../../../src/remedios/doses'
import type { Remedio } from '../../../src/remedios/types'
import { linhasAlergias, textoAlergias, type PerfilAlergias } from '../../../src/saude/alergias'
import { carregarPerfilAlergias } from '../../../src/saude/alergiasDados'
import { diasAte, type Vacina } from '../../../src/saude/types'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'

const LOGO = require('../../../assets/logo-petlive.png')

/** "12/09/25", como na tabela do protótipo. */
function dataCurta(iso: string | null): string {
  if (!iso) return '—'
  const [a, m, d] = iso.split('-')
  return `${d}/${m}/${a.slice(2)}`
}

/**
 * Carteirinha (redesenho, canvas "Carteirinha"): o cartão azul com o pet e
 * os dados de identificação, os avisos de vacina e alergia, as listas de
 * vacinas e remédios, e PDF, QR e cartão do pet. Num lugar só para mostrar ou enviar. Só aparecem os dados
 * que o tutor registrou; o envio usa o menu de compartilhar do sistema.
 */
export default function TelaCarteirinha() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const { user } = useAuth()
  const plano = usePlano()
  const pet = pets.find((p) => p.id === id) ?? null

  const [vacinas, setVacinas] = useState<Vacina[]>([])
  const [remedios, setRemedios] = useState<Remedio[]>([])
  const [perfil, setPerfil] = useState<PerfilAlergias | null>(null)
  const [erroAlergias, setErroAlergias] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [perfilTutor, setPerfilTutor] = useState<{ id: string; nome: string | null } | null>(null)
  const tutor = perfilTutor?.id === user?.id ? perfilTutor?.nome ?? null : null
  const [campos, setCampos] = useState({ ...camposPdfIniciais })
  const [opcoesPdf, setOpcoesPdf] = useState(false)
  const [erroDados, setErroDados] = useState(false)
  const [gerando, setGerando] = useState(false)
  const ocupado = useRef(false)

  const gerarPdf = async (enviar = false) => {
    if (!pet || carregando || erroDados || ocupado.current) return
    if (plano !== 'premium') {
      convidarPremium('carteirinha_pdf')
      return
    }
    // Um PDF sem as alergias cadastradas pareceria completo: melhor não gerar.
    if (campos.alergias && !perfil) {
      Alert.alert('Alergias não carregadas', 'Não deu para ler as alergias cadastradas. Abra a carteirinha de novo com internet ou desmarque Alergias e condições.')
      return
    }
    ocupado.current = true
    setGerando(true)
    try {
      const html = htmlCarteirinha(perfil ? { ...pet, alergias: textoAlergias(perfil, pet.alergias) } : pet, tutor, vacinas, remedios, campos)
      const resultado = await (enviar ? compartilharPdf(html) : abrirPdf(html))
      if (resultado === 'sem-modulo') Alert.alert('Atualize o app', 'O PDF precisa da versão mais nova do PetLive na loja de apps.')
      if (resultado === 'indisponivel') Alert.alert('Envio indisponível', 'Use a prévia para imprimir ou salvar o PDF neste aparelho.')
    } catch {
      Alert.alert('Não deu para gerar o PDF', 'Tente de novo em instantes.')
    } finally {
      ocupado.current = false
      setGerando(false)
    }
  }

  useFocusEffect(
    useCallback(() => {
      if (!id) return
      let vivo = true
      setCarregando(true)
      setErroDados(false)
      setOpcoesPdf(false)
      setPerfil(null)
      setErroAlergias(false)
      carregarPerfilAlergias(id).then((p) => vivo && setPerfil(p), () => vivo && setErroAlergias(true))
      Promise.all([
        supabase.from('vaccinations').select('*').eq('pet_id', id).order('aplicada_em', { ascending: false }),
        remediosEmUso(id),
      ]).then(([resVacinas, emUso]) => {
        if (!vivo) return
        if (resVacinas.error) throw resVacinas.error
        setVacinas((resVacinas.data ?? []) as Vacina[])
        setRemedios(emUso)
        setCarregando(false)
      }).catch(() => {
        if (!vivo) return
        setErroDados(true)
        setCarregando(false)
      })
      return () => {
        vivo = false
      }
    }, [id, setOpcoesPdf]),
  )

  useEffect(() => {
    if (!user) return
    let vivo = true
    supabase
      .from('profiles')
      .select('nome')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => { if (vivo) setPerfilTutor({ id: user.id, nome: data?.nome?.trim() || null }) })
    return () => { vivo = false }
  }, [user])

  if (!pet) {
    return (
      <View style={[estilos.tela, estilos.centro]}>
        <ActivityIndicator color={colors.primaryDeep} />
      </View>
    )
  }

  const alergias = perfil ? linhasAlergias(perfil) : []
  const alergiasLivres = (pet.alergias ?? '').split(/[,;\n]/).map((a) => a.trim()).filter(Boolean)
  const todasAlergias = [...alergias, ...alergiasLivres]
  const proxima = proximaVacina(vacinas)
  const especie = pet.especie === 'gato' ? 'Gato' : 'Cão'
  const sexo = pet.sexo ? (pet.sexo === 'femea' ? 'fêmea' : 'macho') : null
  const vencidas = vacinas.filter((v) => (diasAte(v.proxima_dose) ?? 0) < 0).length
  const selo = carregando || vacinas.length === 0 ? null : vencidas ? { texto: vencidas === 1 ? '1 vacina vencida' : `${vencidas} vacinas vencidas`, perigo: true } : { texto: 'Vacinas em dia', perigo: false }
  const campo = (rotulo: string, valor: string) => (
    <View style={estilos.campo}>
      <Text style={estilos.campoRotulo}>{rotulo}</Text>
      <Text style={estilos.campoValor} numberOfLines={1} selectable>{valor}</Text>
    </View>
  )

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="carteirinha" subtitulo="Documentos" titulo="Carteirinha" />

      <ScrollView style={estilos.flex} contentContainerStyle={[estilos.conteudo, { paddingBottom: alturaRodape() + 12 }]} showsVerticalScrollIndicator={false}>
        {/* O cartão: o que se mostra na portaria da clínica ou do hotel. */}
        <Surgir indice={0} style={estilos.cartao}>
          <View style={estilos.cartaoTopo}>
            <View style={estilos.marca}>
              <Image source={LOGO} style={estilos.logo} accessibilityIgnoresInvertColors />
              <Text style={estilos.marcaTexto}>PetLive</Text>
            </View>
            {selo ? (
              <Text style={[estilos.selo, selo.perigo && estilos.seloPerigo]}>{selo.texto}</Text>
            ) : null}
          </View>
          <View style={estilos.identidade}>
            <View style={estilos.avatar}>
              {pet.foto_url ? (
                <Image source={{ uri: pet.foto_url }} style={[estilos.avatarFoto, molduraDaBorda(pet.borda)]} accessibilityLabel={`Foto de ${pet.nome}`} />
              ) : (
                <AvatarPet especie={pet.especie} foto={null} size={64} borda={pet.borda} />
              )}
            </View>
            <View style={estilos.flex}>
              <Text style={estilos.nome} numberOfLines={1} accessibilityRole="header">{pet.nome}</Text>
              <Text style={estilos.raca} numberOfLines={1}>{[especie, pet.raca, sexo].filter(Boolean).join(' · ')}</Text>
            </View>
          </View>
          <View style={estilos.campos}>
            {campo('Idade', idadeEmAnos(pet.nascimento) ?? '—')}
            {campo('Peso', pet.peso_atual ? `${String(pet.peso_atual).replace('.', ',')} kg` : '—')}
            {campo('Microchip', pet.microchip ? formatarMicrochip(pet.microchip) : '—')}
            {campo('Tutor', tutor ?? '—')}
            {campo('Castrado', pet.castrado === null ? '—' : pet.castrado ? 'Sim' : 'Não')}
            {campo('Veterinário', pet.veterinario || '—')}
          </View>
        </Surgir>

        {carregando ? (
          <ActivityIndicator color={colors.primaryDeep} style={estilos.carregando} />
        ) : (
          <>
            {proxima && proxima.dias <= 7 ? (
              <Aviso
                titulo={proxima.dias < 0 ? textoProximaVacina(proxima) : `${proxima.vacina.nome} vence ${proxima.dias === 0 ? 'hoje' : `em ${proxima.dias} ${proxima.dias === 1 ? 'dia' : 'dias'}`}`}
                tom={proxima.dias < 0 ? 'perigo' : 'atencao'}
              />
            ) : null}

            {todasAlergias.length > 0 || erroAlergias ? (
              <Aviso
                titulo="Alergias e condições"
                sub={erroAlergias ? 'Não deu para carregar as alergias cadastradas. Esta lista pode estar incompleta.' : todasAlergias.join(' · ')}
                tom="perigo"
              />
            ) : null}

            <View style={estilos.grupo}>
              <SecaoRotulo texto="Vacinas" />
              <Lista>
                {vacinas.length === 0 ? <Linha titulo="Nenhuma vacina registrada" /> : null}
                {vacinas.map((v) => {
                  const dias = diasAte(v.proxima_dose)
                  const vencida = dias !== null && dias < 0
                  const perto = dias !== null && dias >= 0 && dias <= 30
                  return (
                    <Linha
                      key={v.id}
                      titulo={v.nome}
                      sub={v.proxima_dose ? `Próxima ${dataCurta(v.proxima_dose)}` : `Aplicada ${dataCurta(v.aplicada_em)}`}
                      direita={
                        dias === null ? null : (
                          <Etiqueta
                            texto={vencida ? 'Vencida' : perto ? (dias === 0 ? 'Hoje' : `${dias} ${dias === 1 ? 'dia' : 'dias'}`) : 'Em dia'}
                            tom={vencida ? 'perigo' : perto ? 'atencao' : 'ok'}
                          />
                        )
                      }
                    />
                  )
                })}
              </Lista>
            </View>

            {remedios.length > 0 ? (
              <View style={estilos.grupo}>
                <SecaoRotulo texto="Remédios em uso" />
                <Lista>
                  {remedios.map((r) => {
                    const { dia, total } = progressoDias(r)
                    return (
                      <Linha
                        key={r.id}
                        titulo={r.nome}
                        sub={[r.dose, r.frequencia].filter(Boolean).join(' · ') || null}
                        direita={<TextoFim texto={total ? `Dia ${dia} de ${total}` : `Dia ${dia}`} />}
                      />
                    )
                  })}
                </Lista>
              </View>
            ) : null}

            {pet.observacoes ? (
              <Lista>
                <Linha titulo="Observações" sub={pet.observacoes} icone="livro" tom="neutro" />
              </Lista>
            ) : null}
          </>
        )}

        {erroDados ? <Aviso titulo="Não carregou tudo" sub="Volte e abra a carteirinha de novo antes de gerar o PDF." tom="atencao" /> : null}

        <Lista>
          <Linha
            titulo="Salvar em PDF"
            sub="Para imprimir ou mandar para a clínica"
            icone="documento"
            tom="roxo"
            direita={plano === 'premium' ? undefined : <Etiqueta texto="PRO" tom="roxo" />}
            onPress={() => setOpcoesPdf(!opcoesPdf)}
          />
          <Linha titulo="QR da coleira" sub="Quem achar o pet fala com você" icone="mira" tom="roxo" onPress={() => router.push({ pathname: '/pet/[id]/qr', params: { id: pet.id } })} />
          <Linha titulo="Cartão do pet" sub="Imagem para compartilhar" icone="camera" tom="roxo" onPress={() => router.push({ pathname: '/pet/[id]/cartao', params: { id: pet.id } })} />
        </Lista>

        {opcoesPdf ? <View style={estilos.bloco}>
          <Text style={estilos.blocoTitulo}>O que incluir no PDF</Text>
          <Text style={estilos.nota}>Nome e dados básicos do pet sempre aparecem. Escolha os demais campos e confira a prévia antes de enviar.</Text>
          {(Object.keys(camposPdf) as (keyof typeof camposPdf)[]).map((c) => <View key={c} style={estilos.opcao}>
            <Text style={[estilos.textoLivre, estilos.flex]}>{camposPdf[c]}</Text>
            <Switch accessibilityLabel={camposPdf[c]} value={campos[c]} disabled={gerando} onValueChange={(valor) => setCampos((atual) => ({ ...atual, [c]: valor }))} />
          </View>)}
          <BotaoPrimario titulo={gerando ? 'Preparando PDF…' : 'Prévia / imprimir'} desabilitado={gerando || carregando || erroDados} onPress={() => { void gerarPdf() }} />
          <BotaoPrimario titulo="Gerar e enviar PDF" desabilitado={gerando || carregando || erroDados} onPress={() => { void gerarPdf(true) }} />
          <Text style={estilos.nota}>O arquivo enviado não expira. Quem receber poderá guardar uma cópia.</Text>
        </View> : null}

        <Apoio texto="Dados informados pelo tutor. Ao compartilhar, você escolhe o que vai no link e por quanto tempo ele vale." />
      </ScrollView>

      <RodapeFixo titulo="Compartilhar carteirinha" onPress={() => router.push(`/pet/${pet.id}/compartilhar`)} />
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  centro: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, gap: 14 },
  carregando: { marginTop: 24 },
  grupo: { gap: 8 },
  // Cartão no azul da marca: o único bloco colorido da tela.
  cartao: { backgroundColor: colors.primary, borderRadius: 24, padding: 18, gap: 14 },
  cartaoTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  marca: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  logo: { width: 26, height: 26, borderRadius: 7 },
  marcaTexto: { fontFamily: fontFamily.extraBold, fontSize: 15, color: colors.black },
  selo: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.successText, backgroundColor: colors.white, borderRadius: 999, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 5 },
  seloPerigo: { color: colors.emergency },
  identidade: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  avatarFoto: { width: 64, height: 64, borderRadius: 20 },
  nome: { fontFamily: fontFamily.extraBold, fontSize: 26, lineHeight: 31, letterSpacing: -0.6, color: colors.black },
  raca: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.primaryDark },
  campos: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, backgroundColor: 'rgba(255,255,255,0.55)', borderRadius: 16, padding: 12 },
  campo: { width: '50%', paddingRight: 8 },
  campoRotulo: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.primaryDark },
  campoValor: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  bloco: { borderRadius: 22, padding: 16, gap: 10, backgroundColor: colors.surface },
  blocoTitulo: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  opcao: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  textoLivre: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.black },
  nota: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
})
