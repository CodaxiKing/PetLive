import { useCallback, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Surgir } from '../../../../src/components/Animacoes'
import { alturaRodape, Apoio, Aviso, Etiqueta, Linha, Lista, RodapeFixo, SecaoRotulo } from '../../../../src/components/Design'
import { AvisoOffline } from '../../../../src/components/AvisoOffline'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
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
 * Condições de saúde (redesenho, canvas "Condições"): as condições que o veterinário diagnosticou e o tutor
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
      <HeroiOnda icone="coracao" subtitulo={pet.nome} titulo="Condições de saúde" />
      <ScrollView contentContainerStyle={[estilos.conteudo, { paddingBottom: alturaRodape() + 12 }]} showsVerticalScrollIndicator={false}>
        <AvisoOffline />

        {condicoes == null && !erro ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : null}
        {erro && condicoes == null ? <Text style={estilos.erro}>{erro}</Text> : null}

        {ativas.length > 0 ? (
          <Surgir style={estilos.grupo}>
            <SecaoRotulo texto="Em acompanhamento" />
            <Lista>
              {ativas.map((c) => {
                const definicao = doCatalogo(c.tipo)
                if (!definicao) return null
                const resumo = resumoCondicao(registros.filter((r) => r.condicao_id === c.id), definicao, hoje, DIAS_RESUMO)
                const desde = tempoDesde(c.diagnosticada_em, hoje)
                return (
                  <Linha
                    key={c.id}
                    titulo={definicao.nome}
                    sub={[desde ? `Diagnóstico ${desde.toLocaleLowerCase('pt-BR')}` : null, resumo.texto].filter(Boolean).join(' · ')}
                    icone="coracao"
                    tom="saude"
                    direita={<Etiqueta texto="Em tratamento" tom="saude" />}
                    rotuloAcessivel={`${definicao.nome}. ${resumo.texto}`}
                    onPress={() => abrir(c)}
                  />
                )
              })}
            </Lista>
          </Surgir>
        ) : null}

        {condicoes != null && condicoes.length === 0 ? (
          <Aviso
            titulo="Nenhuma condição em acompanhamento"
            sub="Se o veterinário diagnosticou alergia, diabetes ou epilepsia, adicione aqui para registrar a evolução e levar tudo para a consulta."
            tom="neutro"
          />
        ) : null}

        <Lista>
          <Linha
            titulo="Perfil de alergias"
            sub="O que vai na ficha de emergência e na carteirinha"
            icone="alerta"
            tom="atencao"
            onPress={() => router.push({ pathname: '/pet/[id]/saude/alergias', params: { id: pet.id } })}
          />
        </Lista>

        {encerradas.length > 0 ? (
          <View style={estilos.grupo}>
            <SecaoRotulo texto="Encerradas" />
            <Lista>
              {encerradas.map((c) => (
                <Linha
                  key={c.id}
                  titulo={doCatalogo(c.tipo)?.nome ?? 'Condição'}
                  sub={c.encerrada_em ? `Encerrada em ${dataParaExibicao(c.encerrada_em)}` : 'Encerrada'}
                  onPress={() => abrir(c)}
                />
              ))}
            </Lista>
          </View>
        ) : null}

        {condicoes != null ? <Apoio texto={AVISO_CONDICAO} /> : null}
      </ScrollView>

      <RodapeFixo
        titulo="Adicionar condição"
        desabilitado={somenteLeitura || condicoes == null}
        nota={somenteLeitura ? motivoSomenteLeitura(limites?.dados, id) ?? undefined : undefined}
        onPress={() => router.push({ pathname: '/pet/[id]/saude/nova', params: { id: pet.id } })}
      />
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, gap: 14 },
  centro: { paddingVertical: 48, alignItems: 'center', gap: 6 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 40 },
  grupo: { gap: 8 },
})
