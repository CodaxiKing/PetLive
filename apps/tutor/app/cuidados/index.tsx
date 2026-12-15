import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { AvisoOffline } from '../../src/components/AvisoOffline'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { Icone } from '../../src/components/Icone'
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
    const ids = idsRemedios ? idsRemedios.split(',') : []
    const [f, d, a] = await Promise.allSettled([
      carregarFeitos(petId, inicioDoDia),
      garantirDosesHoje(remedios.filter((r) => ids.includes(r.id))).then(() => carregarDosesHoje(ids)),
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

  const botao = (chave: string, rotulo: string, descricao: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={descricao} disabled={somenteLeitura || ocupado != null} onPress={onPress} style={({ pressed }) => [estilos.botao, pressed && { opacity: 0.7 }]}>
      {ocupado === chave ? <ActivityIndicator size="small" color={colors.black} /> : <Text style={estilos.botaoTexto}>{rotulo}</Text>}
    </Pressable>
  )
  const selo = (
    <View style={[estilos.botao, estilos.selo]} accessible accessibilityLabel="Feito">
      <Icone nome="check" size={16} cor={colors.white} espessura={2.4} />
    </View>
  )

  return (
    <View style={estilos.tela}>
      <HeroiOnda subtitulo={pet?.nome ?? 'Rotina'} titulo="Cuidados de hoje" />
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
        {pet && erro ? <Text style={estilos.erro}>Parte dos cuidados não carregou: {erro}</Text> : null}

        {pet && !carregandoTudo ? (
          <>
            <Text style={estilos.resumo} accessibilityRole="header">{resumoHoje(contagem)}</Text>
            {somenteLeitura ? <Text style={estilos.sub}>{motivoSomenteLeitura(limites?.dados, pet.id)}</Text> : null}
            {alimentacao?.restricoes.length ? (
              <View style={estilos.restricoes}>
                <Text style={estilos.itemTitulo}>Não pode comer</Text>
                <Text style={estilos.sub}>{textoRestricoes(alimentacao.restricoes)}</Text>
              </View>
            ) : null}

            <View style={estilos.bloco}>
              <View style={estilos.blocoTopo}>
                <Text style={[estilos.secao, estilos.flex]}>Cuidados</Text>
                <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push({ pathname: '/lembretes/rotina', params: { petId: pet.id } })}>
                  <Text style={estilos.acao}>Ajustar rotina</Text>
                </Pressable>
              </View>
              {pendentes.length === 0 && feitosHoje.length === 0 ? <Text style={estilos.sub}>Nenhum cuidado previsto para hoje. Banho, tosa, unhas, ouvidos e outros itens ficam em Ajustar rotina.</Text> : null}
              {pendentes.map((c, i) => (
                <View key={c.lembrete.id} style={[estilos.item, i > 0 && estilos.divisoria]}>
                  <View style={estilos.flex}>
                    <Text style={estilos.itemTitulo} numberOfLines={2}>{c.lembrete.titulo}</Text>
                    <Text style={c.atrasoDias > 0 ? estilos.atrasado : estilos.sub}>{rotuloPendente(c)}</Text>
                    {distribuir ? (
                      <Pressable accessibilityRole="button" accessibilityHint="Escolhe quem faz este cuidado" hitSlop={10} onPress={() => setDistribuindo(c)}>
                        <Text style={estilos.quemFaz}>{rotuloResponsavel(c.lembrete.responsavel_id, session?.user.id, cuidadores) ?? 'Escolher quem faz'}</Text>
                      </Pressable>
                    ) : c.lembrete.responsavel_id ? (
                      <Text style={estilos.sub}>{rotuloResponsavel(c.lembrete.responsavel_id, session?.user.id, cuidadores)}</Text>
                    ) : null}
                  </View>
                  {botao(c.lembrete.id, 'Feito', `Marcar como feito: ${c.lembrete.titulo}`, () => concluir(c))}
                </View>
              ))}
              {feitosHoje.map((f, i) => (
                <View key={f.id} style={[estilos.item, (i > 0 || pendentes.length > 0) && estilos.divisoria]}>
                  <View style={estilos.flex}>
                    <Text style={estilos.itemTitulo} numberOfLines={2}>{f.titulo}</Text>
                    <Text style={estilos.feito}>
                      Feito às {horaLocal(f.feito_em)}
                      {autor(f.feito_por) ? ` por ${autor(f.feito_por)}` : ''}
                    </Text>
                  </View>
                  {selo}
                </View>
              ))}
            </View>

            {dosesDoDia.length > 0 ? (
              <View style={estilos.bloco}>
                <Text style={estilos.secao}>Remédios e suplementos</Text>
                {dosesDoDia.map((d, i) => {
                  const remedio = remediosDoPet.find((r) => r.id === d.medication_id)
                  const nome = remedio?.nome ?? 'Remédio'
                  return (
                    <View key={d.id} style={[estilos.item, i > 0 && estilos.divisoria]}>
                      <View style={estilos.flex}>
                        <Text style={estilos.itemTitulo} numberOfLines={1}>{`${horaDaDose(d.prevista_para)} · ${nome}`}</Text>
                        {remedio?.dose ? <Text style={estilos.sub} numberOfLines={1}>{remedio.dose}</Text> : null}
                        {d.confirmada_em ? <Text style={estilos.feito}>Dada às {horaLocal(d.confirmada_em)}</Text> : null}
                      </View>
                      {d.confirmada_em ? selo : botao(d.id, 'Dei', `Marcar a dose das ${horaDaDose(d.prevista_para)} de ${nome} como dada`, () => fazer(d.id, () => confirmarDose(d.id)))}
                    </View>
                  )
                })}
              </View>
            ) : null}

            {refeicoes.length > 0 ? (
              <View style={estilos.bloco}>
                <View style={estilos.blocoTopo}>
                  <Text style={[estilos.secao, estilos.flex]}>Refeições</Text>
                  <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push({ pathname: '/pet/[id]/alimentacao', params: { id: pet.id } })}>
                    <Text style={estilos.acao}>Alimentação</Text>
                  </Pressable>
                </View>
                {refeicoes.map((r, i) => (
                  <View key={r.plano.id} style={[estilos.item, i > 0 && estilos.divisoria]}>
                    <View style={estilos.flex}>
                      <Text style={estilos.itemTitulo} numberOfLines={1}>{`${r.plano.horario} · ${r.alimento?.nome ?? 'Alimento'}`}</Text>
                      <Text style={estilos.sub}>{formatarQuantidade(r.plano.quantidade, r.plano.unidade)}</Text>
                      {r.servida ? (
                        <Text style={estilos.feito}>
                          Servida às {horaLocal(r.servida.servida_em)}
                          {autor(r.servida.criado_por ?? null) ? ` por ${autor(r.servida.criado_por ?? null)}` : ''}
                        </Text>
                      ) : null}
                    </View>
                    {r.servida ? selo : botao(r.plano.id, 'Servi', `Marcar a refeição das ${r.plano.horario} como servida`, () => servir(r))}
                  </View>
                ))}
              </View>
            ) : null}

            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/cuidados/historico', params: { petId: pet.id } })} style={estilos.historico}>
              <Text style={estilos.acao}>Ver o histórico de cuidados</Text>
            </Pressable>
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
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 24, paddingBottom: 32, gap: 12 },
  centro: { paddingVertical: 48 },
  pets: { gap: 8 },
  pilula: { minHeight: 44, justifyContent: 'center', borderRadius: 999, paddingHorizontal: 16, backgroundColor: colors.surface },
  pilulaAtiva: { backgroundColor: colors.black },
  pilulaTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pilulaTextoAtiva: { color: colors.white },
  vazio: { fontFamily: fontFamily.regular, fontSize: 14, color: colors.textMuted, textAlign: 'center', paddingVertical: 40 },
  erro: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 18, color: colors.danger },
  resumo: { fontFamily: fontFamily.bold, fontSize: 20, color: colors.black },
  restricoes: { backgroundColor: colors.warningSurface, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 16 },
  bloco: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18, gap: 4 },
  blocoTopo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  secao: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  acao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  itemTitulo: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 20, color: colors.black },
  feito: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.successText, marginTop: 2 },
  quemFaz: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.primaryDeep, marginTop: 4 },
  atrasado: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.warningText, marginTop: 2 },
  botao: { minWidth: 72, height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  selo: { backgroundColor: colors.black },
  botaoTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  historico: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
})
