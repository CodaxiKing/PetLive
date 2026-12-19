import { useCallback, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Surgir, Tocavel } from '../../../../src/components/Animacoes'
import { AvisoOffline } from '../../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { Icone } from '../../../../src/components/Icone'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { dataParaExibicao } from '../../../../src/pets/types'
import { motivoSomenteLeitura } from '../../../../src/premium/limites'
import { useLimitesPlano } from '../../../../src/premium/useLimitesPlano'
import { carregarCatalogo, carregarCondicoes, carregarRegistrosDoPet } from '../../../../src/saude/condicoes'
import { AVISO_CONDICAO, CATALOGO_EMBUTIDO, type Condicao } from '../../../../src/saude/condicoesCatalogo'
import { resumoCondicao, tempoDesde, type CondicaoPet, type RegistroCondicao } from '../../../../src/saude/condicoesRegras'
import { isoLocal } from '../../../../src/saude/diarioRegras'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

const DIAS_RESUMO = 30

/**
 * Minha Saúde: as condições que o veterinário diagnosticou e o tutor
 * acompanha. Cada uma abre o próprio painel. O app organiza os registros;
 * não diagnostica nem indica tratamento.
 */
export default function TelaMinhaSaude() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true

  const [catalogo, setCatalogo] = useState<Condicao[]>(CATALOGO_EMBUTIDO)
  const [condicoes, setCondicoes] = useState<CondicaoPet[] | null>(null)
  const [registros, setRegistros] = useState<RegistroCondicao[]>([])
  const [erro, setErro] = useState<string | null>(null)

  useFocusEffect(
    useCallback(() => {
      if (!id) return
      let vivo = true
      carregarCatalogo().then((c) => vivo && setCatalogo(c))
      Promise.all([carregarCondicoes(id), carregarRegistrosDoPet(id, new Date(Date.now() - DIAS_RESUMO * 86_400_000))]).then(
        ([lista, regs]) => {
          if (!vivo) return
          setCondicoes(lista)
          setRegistros(regs)
          setErro(null)
        },
        (e) => vivo && setErro(mensagemDeErro(textoDeErro(e))),
      )
      return () => {
        vivo = false
      }
    }, [id]),
  )

  if (!pet) return <View style={estilos.tela} />

  const hoje = isoLocal(new Date())
  const ativas = (condicoes ?? []).filter((c) => c.ativa)
  const encerradas = (condicoes ?? []).filter((c) => !c.ativa)
  const doCatalogo = (tipo: string) => catalogo.find((c) => c.tipo === tipo)
  const abrir = (condicao: CondicaoPet) => router.push({ pathname: '/pet/[id]/saude/[condicao]', params: { id: pet.id, condicao: condicao.id } })

  return (
    <View style={estilos.tela}>
      <HeroiOnda subtitulo={pet.nome} titulo="Minha Saúde" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <AvisoOffline />

        {condicoes == null && !erro ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : null}
        {erro && condicoes == null ? <Text style={estilos.erro}>{erro}</Text> : null}

        {condicoes != null && condicoes.length === 0 ? (
          <View style={estilos.centro}>
            <Text style={estilos.vazioTitulo}>Nenhuma condição em acompanhamento</Text>
            <Text style={estilos.vazioTexto}>
              Se o veterinário diagnosticou uma condição que pede acompanhamento, como alergia, diabetes ou epilepsia, adicione aqui para registrar a evolução e levar tudo organizado para a consulta.
            </Text>
          </View>
        ) : null}

        <Tocavel accessibilityRole="button" onPress={() => router.push({ pathname: '/pet/[id]/saude/alergias', params: { id: pet.id } })} style={estilos.cartao}>
          <View style={estilos.icone}>
            <Icone nome="alerta" size={20} cor={colors.healthText} espessura={2.2} />
          </View>
          <View style={estilos.flex}>
            <Text style={estilos.nome}>Perfil de alergias</Text>
            <Text style={estilos.sub}>O que vai na ficha de emergência e na carteirinha</Text>
          </View>
          <Icone nome="seta" size={18} cor={colors.textMuted} />
        </Tocavel>

        {ativas.map((c, indice) => {
          const definicao = doCatalogo(c.tipo)
          if (!definicao) return null
          const resumo = resumoCondicao(registros.filter((r) => r.condicao_id === c.id), definicao, hoje, DIAS_RESUMO)
          const desde = tempoDesde(c.diagnosticada_em, hoje)
          return (
            <Surgir key={c.id} indice={indice}>
              <Tocavel accessibilityRole="button" accessibilityLabel={`${definicao.nome}. ${resumo.texto}`} onPress={() => abrir(c)} style={estilos.cartao}>
                <View style={estilos.icone}>
                  <Icone nome="coracao" size={20} cor={colors.healthText} espessura={2.2} />
                </View>
                <View style={estilos.flex}>
                  <Text style={estilos.nome}>{definicao.nome}</Text>
                  <Text style={estilos.sub}>{resumo.texto}</Text>
                  {desde ? <Text style={estilos.sub}>Diagnóstico: {desde.toLocaleLowerCase('pt-BR')}</Text> : null}
                </View>
                <Icone nome="seta" size={18} cor={colors.textMuted} />
              </Tocavel>
            </Surgir>
          )
        })}

        {encerradas.length > 0 ? (
          <View style={estilos.grupo}>
            <Text style={estilos.secao}>Encerradas</Text>
            <View style={estilos.encerradas}>
              {encerradas.map((c, i) => (
                <Tocavel key={c.id} accessibilityRole="button" onPress={() => abrir(c)} style={[estilos.encerrada, i > 0 && estilos.divisoria]}>
                  <View style={estilos.flex}>
                    <Text style={estilos.encerradaNome}>{doCatalogo(c.tipo)?.nome ?? 'Condição'}</Text>
                    <Text style={estilos.sub}>{c.encerrada_em ? `Encerrada em ${dataParaExibicao(c.encerrada_em)}` : 'Encerrada'}</Text>
                  </View>
                  <Icone nome="seta" size={16} cor={colors.textMuted} />
                </Tocavel>
              ))}
            </View>
          </View>
        ) : null}

        {condicoes != null ? <Text style={estilos.aviso}>{AVISO_CONDICAO}</Text> : null}
      </ScrollView>

      <View style={estilos.rodape}>
        {somenteLeitura ? <Text style={estilos.leitura}>{motivoSomenteLeitura(limites?.dados, id)}</Text> : null}
        <BotaoPrimario
          titulo="Adicionar condição"
          desabilitado={somenteLeitura || condicoes == null}
          onPress={() => router.push({ pathname: '/pet/[id]/saude/nova', params: { id: pet.id } })}
        />
      </View>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 24, paddingBottom: 24, gap: 12 },
  centro: { paddingVertical: 48, alignItems: 'center', gap: 6 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 40 },
  vazioTitulo: { fontFamily: fontFamily.bold, fontSize: 17, color: colors.black, textAlign: 'center' },
  vazioTexto: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21, color: colors.textMuted, textAlign: 'center', paddingHorizontal: 8 },
  cartao: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 28, padding: 16 },
  icone: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.healthSurface, alignItems: 'center', justifyContent: 'center' },
  nome: { fontFamily: fontFamily.bold, fontSize: 17, color: colors.black },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  grupo: { gap: 10, marginTop: 6 },
  secao: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black, marginHorizontal: 4 },
  encerradas: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18 },
  encerrada: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  encerradaNome: { fontFamily: fontFamily.semiBold, fontSize: 15, color: colors.black },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  aviso: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18, color: colors.textMuted, marginTop: 4 },
  rodape: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 28, gap: 8 },
  leitura: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.warningText, textAlign: 'center' },
})
