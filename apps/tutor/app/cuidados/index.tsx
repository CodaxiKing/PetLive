import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { AvisoOffline } from '../../src/components/AvisoOffline'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { Surgir } from '../../src/components/Animacoes'
import { Aviso, BotaoLinha, Linha, Lista, SecaoRotulo, PILULA, Destaque } from '../../src/components/Design'
import { carregarAlimentacao, servirRefeicao, type DadosAlimentacao } from '../../src/alimentacao/dados'
import { formatarQuantidade, refeicoesDoDia, textoRestricoes, type RefeicaoDoDia } from '../../src/alimentacao/regras'
import { useAuth } from '../../src/auth/AuthProvider'
import { carregarFeitos } from '../../src/cuidados/dados'
import { cuidadosPendentes, diaLocal, feitosNoDia, horaLocal, resumoHoje, rotuloPendente, somarHoje, type CuidadoFeito, type CuidadoPendente } from '../../src/cuidados/regras'
import { EscolherResponsavel } from '../../src/guarda/EscolherResponsavel'
import { carregarCuidadores, nomeAutor, type Cuidadores } from '../../src/guarda/guarda'
import { podeDistribuir, rotuloResponsavel } from '../../src/guarda/permissoes'
import { useLembretes } from '../../src/lembretes/LembretesProvider'
import { mensagemDeErro } from '../../src/lib/cacheOffline'
import { textoDeErro } from '../../src/lib/erros'
import { usePets } from '../../src/pets/PetsProvider'
import { motivoSomenteLeitura } from '../../src/premium/limites'
import { useLimitesPlano } from '../../src/premium/useLimitesPlano'
import { carregarDosesHoje, confirmarDose, garantirDosesHoje, horaDaDose, type DoseHoje } from '../../src/remedios/doses'
import { useRemedios } from '../../src/remedios/RemediosProvider'
import { colors } from '../../src/theme/colors'
import { fontFamily } from '../../src/theme/typography'

const p2 = (n: number) => String(n).padStart(2, '0')
const horaAgora = () => `${p2(new Date().getHours())}:${p2(new Date().getMinutes())}`

/**
 * Cuidados de hoje: tudo o que está previsto para o dia de um pet, com
 * marcar como feito. Junta os lembretes e a rotina, as doses de remédio e
 * suplemento e as refeições. Quem divide a guarda vê quem já fez o quê.
 */
export default function CuidadosDeHoje() {
  const { petId: petParam } = useLocalSearchParams<{ petId?: string }>()
  const { session } = useAuth()
  const { pets, petAtivo } = usePets()
  const { lembretes, concluirLembrete, definirResponsavel, recarregar: recarregarLembretes } = useLembretes()
  const { remedios } = useRemedios()
  const limites = useLimitesPlano()

  const [petEscolhido, setPetEscolhido] = useState<string | null>(null)
  const petId = petEscolhido ?? petParam ?? petAtivo?.id ?? pets[0]?.id ?? null
  const pet = pets.find((p) => p.id === petId) ?? null
  const somenteLeitura = petId != null && limites?.dados?.petsSomenteLeitura.includes(petId) === true

  const [feitos, setFeitos] = useState<CuidadoFeito[] | null>(null)
  const [doses, setDoses] = useState<DoseHoje[] | null>(null)
  const [alimentacao, setAlimentacao] = useState<DadosAlimentacao | null>(null)
  const [cuidadores, setCuidadores] = useState<Cuidadores | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [distribuindo, setDistribuindo] = useState<CuidadoPendente | null>(null)

  const hoje = diaLocal(new Date())
  const remediosDoPet = remedios.filter((r) => r.pet_id === petId && r.ativo)
  const idsRemedios = remediosDoPet.map((r) => r.id).join(',')

  // Cada parte carrega por conta própria: uma que falha não esconde as outras.
  const carregar = useCallback(async () => {
    if (!petId) return
    const inicioDoDia = new Date()
    inicioDoDia.setHours(0, 0, 0, 0)
    const doPet = remedios.filter((r) => idsRemedios.split(',').includes(r.id))
    const [f, d, a] = await Promise.allSettled([
      carregarFeitos(petId, inicioDoDia),
      // Gerar as doses de hoje é escrita: sem internet segue com o que já existe.
      garantirDosesHoje(doPet).catch(() => undefined).then(() => carregarDosesHoje(doPet)),
      carregarAlimentacao(petId, diaLocal(new Date())),
    ])
    if (f.status === 'fulfilled') setFeitos(f.value)
    if (d.status === 'fulfilled') setDoses(d.value)
    if (a.status === 'fulfilled') setAlimentacao(a.value)
    const falha = [f, d, a].find((r) => r.status === 'rejected')
    setErro(falha && falha.status === 'rejected' ? mensagemDeErro(textoDeErro(falha.reason)) : null)
    // `remedios` muda de identidade a cada carga do provedor; a lista de ids é o que importa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [petId, idsRemedios])

  useFocusEffect(
    useCallback(() => {
      carregar()
      recarregarLembretes().catch(() => undefined)
      if (petId) carregarCuidadores(petId).then(setCuidadores, () => undefined)
    }, [carregar, recarregarLembretes, petId]),
  )

  function escolherPet(id: string) {
    setFeitos(null)
    setDoses(null)
    setAlimentacao(null)
    setCuidadores(null)
    setErro(null)
    setPetEscolhido(id)
  }

  const pendentes = petId ? cuidadosPendentes(lembretes, petId, hoje) : []
  const feitosHoje = feitosNoDia(feitos ?? [], hoje)
  const dosesDoDia = (doses ?? []).filter((d) => !d.pulada)
  const refeicoes = alimentacao ? refeicoesDoDia(alimentacao.plano, alimentacao.alimentos, alimentacao.servidas, hoje, horaAgora()) : []
  const contagem = somarHoje([
    { pendentes: pendentes.length, feitos: feitosHoje.length },
    { pendentes: dosesDoDia.filter((d) => !d.confirmada_em).length, feitos: dosesDoDia.filter((d) => d.confirmada_em).length },
    { pendentes: refeicoes.filter((r) => !r.servida).length, feitos: refeicoes.filter((r) => r.servida).length },
  ])
  const distribuir = !somenteLeitura && podeDistribuir(cuidadores)
  const carregandoTudo = feitos == null && doses == null && alimentacao == null && !erro
  const autor = (id: string | null) => {
    if (!cuidadores || cuidadores.pessoas.length === 0 || !id) return null
    const nome = nomeAutor(id, session?.user.id, cuidadores)
    return nome === 'Você' ? 'você' : nome
  }

  async function fazer(chave: string, acao: () => Promise<unknown>) {
    if (ocupado) return
    setOcupado(chave)
    try {
      await acao()
    } catch (e) {
      Alert.alert('Não deu para marcar', mensagemDeErro(textoDeErro(e)))
    } finally {
      await carregar()
      setOcupado(null)
    }
  }

  const concluir = (c: CuidadoPendente) =>
    fazer(c.lembrete.id, async () => {
      const completo = lembretes.find((l) => l.id === c.lembrete.id)
      if (completo && !(await concluirLembrete(completo))) throw new Error('Não foi possível concluir este cuidado. Tente de novo.')
    })
  const servir = (r: RefeicaoDoDia) =>
    fazer(r.plano.id, async () => {
      if (!(await servirRefeicao(r.plano, r.alimento?.nome ?? 'Refeição', hoje))) Alert.alert('Já foi servida', 'Outra pessoa que cuida do pet já marcou esta refeição hoje.')
    })

  const dei = (chave: string, rotulo: string, onPress: () => void) =>
    somenteLeitura ? null : <BotaoLinha texto={ocupado === chave ? '…' : rotulo} desabilitado={ocupado != null} onPress={onPress} />

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="tarefas" subtitulo={pet?.nome ?? 'Rotina'} titulo="Cuidados de hoje" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <AvisoOffline />
        {pets.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.pets}>
            {pets.map((p) => (
              <Pressable key={p.id} accessibilityRole="radio" accessibilityState={{ checked: p.id === petId }} onPress={() => escolherPet(p.id)} style={[estilos.pilula, p.id === petId && estilos.pilulaAtiva]}>
                <Text style={[estilos.pilulaTexto, p.id === petId && estilos.pilulaTextoAtiva]}>{p.nome}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {!pet ? <Text style={estilos.vazio}>Cadastre um pet para ver os cuidados do dia.</Text> : null}
        {pet && carregandoTudo ? <ActivityIndicator color={colors.primaryDeep} style={estilos.centro} /> : null}
        {pet && erro ? <Aviso titulo="Parte dos cuidados não carregou" sub={erro} tom="atencao" /> : null}

        {pet && !carregandoTudo ? (
          <>
            <Destaque rotulo="Hoje" valor={resumoHoje(contagem)} barra={contagem.pendentes + contagem.feitos ? (contagem.feitos / (contagem.pendentes + contagem.feitos)) * 100 : undefined} />
            {somenteLeitura ? <Text style={estilos.sub}>{motivoSomenteLeitura(limites?.dados, pet.id)}</Text> : null}
            {alimentacao?.restricoes.length ? <Aviso titulo="Não pode comer" sub={textoRestricoes(alimentacao.restricoes)} tom="atencao" /> : null}

            <Surgir style={estilos.grupo}>
              <SecaoRotulo texto="Cuidados" />
              <Lista>
                {pendentes.length === 0 && feitosHoje.length === 0 ? (
                  <Linha titulo="Nada previsto para hoje" sub="Banho, unhas, ouvidos e outros itens ficam em Ajustar rotina." />
                ) : null}
                {pendentes.map((c) => {
                  const quem = rotuloResponsavel(c.lembrete.responsavel_id, session?.user.id, cuidadores)
                  return (
                    <Linha
                      key={c.lembrete.id}
                      marcado={false}
                      titulo={c.lembrete.titulo}
                      sub={[rotuloPendente(c), distribuir ? quem ?? 'Toque para escolher quem faz' : quem].filter(Boolean).join(' · ')}
                      direita={dei(c.lembrete.id, 'Feito', () => concluir(c))}
                      rotuloAcessivel={distribuir ? `${c.lembrete.titulo}. Escolher quem faz` : `Marcar como feito: ${c.lembrete.titulo}`}
                      onPress={distribuir ? () => setDistribuindo(c) : undefined}
                    />
                  )
                })}
                {feitosHoje.map((f) => (
                  <Linha
                    key={f.id}
                    marcado
                    titulo={f.titulo}
                    sub={`Feito às ${horaLocal(f.feito_em)}${autor(f.feito_por) ? ` por ${autor(f.feito_por)}` : ''}`}
                  />
                ))}
              </Lista>
            </Surgir>

            {dosesDoDia.length > 0 ? (
              <Surgir indice={1} style={estilos.grupo}>
                <SecaoRotulo texto="Remédios e suplementos" />
                <Lista>
                  {dosesDoDia.map((d) => {
                    const remedio = remediosDoPet.find((r) => r.id === d.medication_id)
                    const nome = remedio?.nome ?? 'Remédio'
                    const hora = horaDaDose(d.prevista_para)
                    return (
                      <Linha
                        key={d.id}
                        marcado={Boolean(d.confirmada_em)}
                        titulo={`${nome} · ${hora}`}
                        sub={d.confirmada_em ? `Dada às ${horaLocal(d.confirmada_em)}` : remedio?.dose || null}
                        direita={d.confirmada_em ? null : dei(d.id, 'Dei', () => fazer(d.id, () => confirmarDose(d)))}
                        rotuloAcessivel={d.confirmada_em ? `${nome}, dose das ${hora} dada` : `Marcar a dose das ${hora} de ${nome} como dada`}
                      />
                    )
                  })}
                </Lista>
              </Surgir>
            ) : null}

            {refeicoes.length > 0 ? (
              <Surgir indice={2} style={estilos.grupo}>
                <SecaoRotulo texto="Refeições" />
                <Lista>
                  {refeicoes.map((r) => (
                    <Linha
                      key={r.plano.id}
                      marcado={Boolean(r.servida)}
                      titulo={`${r.plano.horario} · ${r.alimento?.nome ?? 'Alimento'}`}
                      sub={
                        r.servida
                          ? `Servida às ${horaLocal(r.servida.servida_em)}${autor(r.servida.criado_por ?? null) ? ` por ${autor(r.servida.criado_por ?? null)}` : ''}`
                          : formatarQuantidade(r.plano.quantidade, r.plano.unidade)
                      }
                      direita={r.servida ? null : dei(r.plano.id, 'Servi', () => servir(r))}
                      rotuloAcessivel={r.servida ? `Refeição das ${r.plano.horario} servida` : `Marcar a refeição das ${r.plano.horario} como servida`}
                    />
                  ))}
                </Lista>
              </Surgir>
            ) : null}

            <Lista>
              <Linha titulo="Ajustar rotina" sub="Banho, unhas, dentes, vermífugo e o que se repete" icone="relogio" tom="dia" onPress={() => router.push({ pathname: '/lembretes/rotina', params: { petId: pet.id } })} />
              {refeicoes.length > 0 ? <Linha titulo="Alimentação" sub="Plano, petiscos e ração" icone="tigela" tom="dia" onPress={() => router.push({ pathname: '/pet/[id]/alimentacao', params: { id: pet.id } })} /> : null}
              <Linha titulo="Calor e clima" sub="Melhores horários para passear" icone="sol" tom="atencao" onPress={() => router.push('/clima')} />
              <Linha titulo="Medo de fogos" sub="Plano para festas e trovões" icone="alerta" tom="atencao" onPress={() => router.push('/cuidados/fogos')} />
              <Linha titulo="Histórico de cuidados" icone="diario" tom="neutro" onPress={() => router.push({ pathname: '/cuidados/historico', params: { petId: pet.id } })} />
            </Lista>
          </>
        ) : null}
      </ScrollView>
      <EscolherResponsavel
        visivel={distribuindo !== null}
        cuidado={distribuindo?.lembrete.titulo}
        cuidadores={cuidadores}
        atual={distribuindo?.lembrete.responsavel_id}
        onEscolher={(id) => {
          const lembrete = lembretes.find((l) => l.id === distribuindo?.lembrete.id)
          if (lembrete) definirResponsavel(lembrete, id).catch((e) => Alert.alert('Não deu para salvar', mensagemDeErro(textoDeErro(e))))
        }}
        onFechar={() => setDistribuindo(null)}
      />
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 14 },
  centro: { paddingVertical: 48 },
  grupo: { gap: 8 },
  pets: { gap: 8 },
  pilula: PILULA.base,
  pilulaAtiva: PILULA.ativa,
  pilulaTexto: PILULA.texto,
  pilulaTextoAtiva: PILULA.textoAtivo,
  vazio: { fontFamily: fontFamily.regular, fontSize: 14, color: colors.textMuted, textAlign: 'center', paddingVertical: 40 },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
})
