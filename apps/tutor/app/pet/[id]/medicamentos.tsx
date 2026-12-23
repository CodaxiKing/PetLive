import { useCallback, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Surgir } from '../../../src/components/Animacoes'
import { AvisoOffline } from '../../../src/components/AvisoOffline'
import { useAoEnviar } from '../../../src/offline/useAoEnviar'
import { alturaRodape, Apoio, BotaoLinha, Etiqueta, Linha, Lista, RodapeFixo, SecaoRotulo, TextoFim } from '../../../src/components/Design'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { supabase } from '../../../src/lib/supabase'
import { usePets } from '../../../src/pets/PetsProvider'
import {
  carregarDosesHoje,
  confirmarDose,
  concluido,
  emTratamentoHoje,
  garantirDosesHoje,
  horaDaDose,
  hojeIso,
  progressoDias,
  type DoseHoje,
} from '../../../src/remedios/doses'
import type { Remedio } from '../../../src/remedios/types'
import { dataParaExibicao, normalizarHorarios } from '../../../src/remedios/types'
import { sincronizarDoses } from '../../../src/notificacoes/doses'
import { colors } from '../../../src/theme/colors'
import { typography } from '../../../src/theme/typography'
import { spacing } from '../../../src/theme/tokens'
import { textoDeErro } from '../../../src/lib/erros'

type Dados = { lista: Remedio[]; doses: DoseHoje[] }

/** Carrega remédios (ativos e concluídos) e as doses de hoje do pet. */
async function carregarTudo(petId: string): Promise<Dados> {
  const { data, error } = await supabase
    .from('medications')
    .select('*')
    .eq('pet_id', petId)
    .order('inicio', { ascending: false })

  if (error) throw new Error(error.message)

  // Suplementos têm a tela própria. O filtro é aqui, e não na consulta, para
  // a tela seguir funcionando num banco que ainda não tem a coluna `tipo`.
  const lista = (
    (data ?? []) as (Omit<Remedio, 'horarios'> & { horarios: (string | number)[] | null })[]
  )
    .filter((linha) => linha.tipo !== 'suplemento')
    .map((linha) => ({
      ...linha,
      horarios: normalizarHorarios(linha.horarios),
    }))

  const emCurso = lista.filter((r) => r.ativo && emTratamentoHoje(r))
  // Gerar as doses de hoje é escrita: sem internet segue com o que já existe.
  await garantirDosesHoje(emCurso).catch(() => undefined)
  const doses = await carregarDosesHoje(emCurso)
  return { lista, doses }
}

/**
 * Remédios (redesenho, canvas "Remédios"): as doses de hoje em ordem de
 * hora, com "Dei" para confirmar; os tratamentos em uso com quanto falta;
 * os concluídos; e "Adicionar remédio" fixo na base.
 */
export default function TelaMedicamentos() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null

  const [lista, setLista] = useState<Remedio[]>([])
  const [doses, setDoses] = useState<DoseHoje[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvandoDose, setSalvandoDose] = useState<string | null>(null)

  useFocusEffect(
    useCallback(() => {
      if (!id) return
      carregarTudo(id).then(
        (dados) => {
          setLista(dados.lista)
          setDoses(dados.doses)
          setCarregando(false)
        },
        (e) => {
          Alert.alert('Não foi possível carregar', textoDeErro(e))
          setCarregando(false)
        },
      )
    }, [id]),
  )

  useAoEnviar(() => {
    if (id)
      carregarTudo(id).then(
        (dados) => {
          setLista(dados.lista)
          setDoses(dados.doses)
        },
        () => undefined,
      )
  })

  const abrirNovo = () => {
    if (!id) return
    router.push({ pathname: '/pet/[id]/remedio/novo', params: { id } })
  }

  const confirmar = async (dose: DoseHoje) => {
    setSalvandoDose(dose.id)
    try {
      await confirmarDose(dose)
      // Dose dada antes da hora: a notificação dela não toca mais.
      sincronizarDoses().catch(() => undefined)
      setDoses((atual) =>
        atual.map((d) =>
          d.id === dose.id ? { ...d, confirmada_em: new Date().toISOString() } : d,
        ),
      )
    } catch (e) {
      const msg = textoDeErro(e)
      if (msg.includes('já marcou')) {
        // Guarda compartilhada: outra pessoa já deu esta dose.
        setDoses((atual) => atual.map((d) => (d.id === dose.id ? { ...d, confirmada_em: d.confirmada_em ?? new Date().toISOString() } : d)))
        sincronizarDoses().catch(() => undefined)
        Alert.alert('Dose já dada', msg)
      } else {
        Alert.alert('Não foi possível confirmar', msg)
      }
    } finally {
      setSalvandoDose(null)
    }
  }

  const hoje = hojeIso()
  const emAndamento = lista.filter((r) => r.ativo && !concluido(r))
  const concluidos = lista.filter(concluido)
  const porId = new Map(lista.map((r) => [r.id, r]))
  const dosesDoDia = [...doses].sort((a, b) => a.prevista_para.localeCompare(b.prevista_para))
  // A próxima a dar é a primeira pendente; as outras esperam a vez dela.
  const proxima = dosesDoDia.find((d) => d.confirmada_em == null)?.id

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="capsula" subtitulo={pet?.nome ?? ''} titulo="Remédios" />

      <ScrollView
        style={estilos.flex}
        contentContainerStyle={[estilos.conteudo, { paddingBottom: alturaRodape() + 12 }]}
        showsVerticalScrollIndicator={false}
      >
        <AvisoOffline />
        {carregando ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : (
          <>
            {dosesDoDia.length > 0 ? (
              <Surgir style={estilos.secao}>
                <SecaoRotulo texto="Doses de hoje" />
                <Lista>
                  {dosesDoDia.map((d) => {
                    const remedio = porId.get(d.medication_id)
                    const confirmada = d.confirmada_em != null
                    const hora = horaDaDose(d.prevista_para)
                    return (
                      <Linha
                        key={d.id}
                        marcado={confirmada}
                        titulo={`${remedio?.nome ?? 'Remédio'} · ${hora}`}
                        sub={confirmada ? 'Dose dada' : remedio?.dose || (d.id === proxima ? 'Próxima dose' : null)}
                        direita={
                          confirmada ? null : (
                            <BotaoLinha texto={salvandoDose === d.id ? '…' : 'Dei'} desabilitado={salvandoDose != null} onPress={() => confirmar(d)} />
                          )
                        }
                        rotuloAcessivel={confirmada ? `Dose das ${hora} confirmada` : `Confirmar dose das ${hora}`}
                      />
                    )
                  })}
                </Lista>
              </Surgir>
            ) : null}

            {emAndamento.length > 0 ? (
              <Surgir indice={1} style={estilos.secao}>
                <SecaoRotulo texto="Em uso" />
                <Lista>
                  {emAndamento.map((m) => {
                    const { dia, total } = progressoDias(m)
                    const comecou = m.inicio <= hoje
                    const restam = total != null ? total - dia : null
                    const fim = !comecou
                      ? <Etiqueta texto={`Começa ${dataParaExibicao(m.inicio).slice(0, 5)}`} tom="azul" />
                      : restam != null
                        ? restam <= 3
                          ? <Etiqueta texto={restam <= 0 ? 'Último dia' : `Acaba em ${restam} ${restam === 1 ? 'dia' : 'dias'}`} tom="atencao" />
                          : <TextoFim texto={`Dia ${dia} de ${total}`} />
                        : <TextoFim texto="Contínuo" />
                    return (
                      <Linha
                        key={m.id}
                        titulo={m.nome}
                        sub={[m.dose, m.frequencia].filter(Boolean).join(' · ') || null}
                        icone="capsula"
                        tom="saude"
                        direita={fim}
                      />
                    )
                  })}
                </Lista>
              </Surgir>
            ) : null}

            {emAndamento.length === 0 && concluidos.length === 0 ? (
              <View style={estilos.centro}>
                <Text style={estilos.vazioTitulo}>Nenhum remédio ainda</Text>
                <Text style={estilos.vazioTexto}>
                  Adicione o tratamento para acompanhar as doses do dia.
                </Text>
              </View>
            ) : null}

            {concluidos.length > 0 ? (
              <Surgir indice={2} style={estilos.secao}>
                <SecaoRotulo texto="Concluídos" />
                <Lista>
                  {concluidos.map((m) => {
                    const { total } = progressoDias(m)
                    return (
                      <Linha
                        key={m.id}
                        titulo={m.nome}
                        sub={`${total != null ? `${total} dias · ` : ''}${m.fim ? `terminou em ${dataParaExibicao(m.fim)}` : 'encerrado'}`}
                        direita={<Etiqueta texto="Concluído" tom="ok" />}
                      />
                    )
                  })}
                </Lista>
              </Surgir>
            ) : null}

            <Apoio texto="O app registra a dose indicada pelo veterinário e nunca sugere uma." />
          </>
        )}
      </ScrollView>

      <RodapeFixo titulo="Adicionar remédio" onPress={abrirNovo} />
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, gap: 14 },
  secao: { gap: 8 },
  centro: { paddingVertical: spacing.xxl, alignItems: 'center' },
  vazioTitulo: { ...typography.h3, color: colors.text, marginBottom: spacing.xs },
  vazioTexto: { ...typography.body, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
})
