import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft } from 'phosphor-react-native/src/icons/ArrowLeft'
import { useLimitesPlano } from '../../../src/premium/useLimitesPlano'
import { AvisoLimitesPlano } from '../../../src/premium/AvisoLimitesPlano'
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useRecurso } from '../../../src/lib/configApp'
import { useAuth } from '../../../src/auth/AuthProvider'
import { carregarCuidadores, nomeAutor, type Cuidadores } from '../../../src/guarda/guarda'
import { Surgir, Tocavel } from '../../../src/components/Animacoes'
import { AvisoOffline } from '../../../src/components/AvisoOffline'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { Icone } from '../../../src/components/Icone'
import { Mascote } from '../../../src/components/Mascote'
import { AbaCalendario } from '../../../src/pets/AbaCalendario'
import { conferirSelos, SELOS, type Selo } from '../../../src/pets/selos'
import { AvatarPet } from '../../../src/pets/AvatarPet'
import { CONQUISTAS, conferirConquistas } from '../../../src/pets/conquistas'
import { conferirSenior } from '../../../src/pets/senior'
import { usePets } from '../../../src/pets/PetsProvider'
import { idadeEmAnos } from '../../../src/pets/types'
import { carregarConsultas, type Consulta } from '../../../src/saude/consultas'
import { GraficoPeso } from '../../../src/saude/GraficoPeso'
import { carregarPesos, formatarKg, type RegistroPeso } from '../../../src/saude/peso'
import { petsComRegistro } from '../../../src/saude/diario'
import { isoLocal } from '../../../src/saude/diarioRegras'
import { dataParaExibicao, diasAte, rotuloDose } from '../../../src/saude/types'
import { useVacinas } from '../../../src/saude/VacinasProvider'
import { useRemedios } from '../../../src/remedios/RemediosProvider'
import { emTratamentoHoje } from '../../../src/remedios/doses'
import { colors } from '../../../src/theme/colors'
import { fontFamily, typography } from '../../../src/theme/typography'
import { shadow } from '../../../src/theme/tokens'

const ABAS = ['Vacinas', 'Peso', 'Consultas'] as const
type Aba = (typeof ABAS)[number]


/** 'YYYY-MM-DD' -> 'DD/MM/AA', como no protótipo. */
function dataCurta(iso: string | null | undefined): string {
  const completa = dataParaExibicao(iso)
  return completa ? completa.replace(/\/(\d{2})(\d{2})$/, '/$2') : ''
}

function BotaoRedondo({ rotulo, onPress, children }: { rotulo: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [estilos.botaoRedondo, pressed && { opacity: 0.7 }]}
    >
      {children}
    </Pressable>
  )
}

/**
 * Tela do pet (protótipo Pet; board P0 "Tela do pet: resumo, abas e
 * etiquetas"): herói com o pet, nome e o alerta da próxima vacina, sexo,
 * idade e peso, e as abas Vacinas, Peso e Consultas com o registro no
 * rodapé. Editar, remédios, calendário sugerido e excluir ficam no topo.
 */
export default function PetDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const limites = useLimitesPlano()
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true
  // Na guarda compartilhada, a ficha é do titular e de quem administra.
  const semFicha = somenteLeitura || limites?.dados?.permissoes?.[id] === 'registrar'
  const comunidade = useRecurso('comunidade', false)
  const { pets, petsMemoria, seniores, marcarSenior, definirPetAtivo, removerPet } = usePets()
  const { vacinas, removerVacina } = useVacinas()
  const { remedios } = useRemedios()
  const [cuidadores, setCuidadores] = useState<Cuidadores | null>(null)
  // " · por Ana" só quando o pet é dividido e foi outra pessoa que registrou.
  const porQuem = (autor?: string | null) =>
    cuidadores?.pessoas.length && autor && autor !== session?.user.id ? ` · por ${nomeAutor(autor, session?.user.id, cuidadores)}` : ''
  const [aba, setAba] = useState<Aba>('Vacinas')
  const [pesos, setPesos] = useState<RegistroPeso[]>([])
  const [consultas, setConsultas] = useState<Consulta[]>([])
  const [menuAberto, setMenuAberto] = useState(false)
  const [calendarioAberto, setCalendarioAberto] = useState(false)
  const [selos, setSelos] = useState<Set<Selo>>(new Set())
  // Diário de saúde: já tem registro hoje? Null enquanto não se sabe.
  const [diarioHoje, setDiarioHoje] = useState<boolean | null>(null)

  const pet = pets.find((p) => p.id === id) ?? null

  // Mantém o pet selecionado em sincronia com a rota (alimenta vacinas e remédios).
  useEffect(() => {
    if (pet) definirPetAtivo(pet.id)
  }, [pet, definirPetAtivo])

  // Peso e consultas recarregam ao voltar dos formulários.
  useFocusEffect(
    useCallback(() => {
      if (!id) return
      let vivo = true
      carregarPesos(id).then(setPesos, () => undefined)
      carregarConsultas(id).then(setConsultas, () => undefined)
      // Pode ter virado sênior desde o último job: o servidor confere e cria a rotina.
      conferirSenior(id).then((senior) => senior && marcarSenior(id), () => undefined)
      conferirSelos(id).then(setSelos, () => undefined)
      // Conquista nova (BUSINESS.md 5.46): o servidor só a devolve como nova uma vez.
      conferirConquistas(id).then((c) => {
        if (!vivo || c.novas.length === 0) return
        const nomes = CONQUISTAS.filter((x) => c.novas.includes(x.chave)).map((x) => x.rotulo)
        Alert.alert(nomes.length === 1 ? 'Nova conquista' : 'Novas conquistas', `${nomes.join(', ')}. Veja as bordas que você já pode usar na foto.`, [
          { text: 'Depois', style: 'cancel' },
          { text: 'Ver conquistas', onPress: () => router.push({ pathname: '/pet/[id]/conquistas', params: { id } }) },
        ])
      }, () => undefined)
      petsComRegistro([id], isoLocal(new Date())).then((feitos) => setDiarioHoje(feitos.has(id)), () => undefined)
      // Guarda compartilhada: nomes para o "por Ana" nos registros.
      carregarCuidadores(id).then(setCuidadores, () => setCuidadores(null))
      return () => {
        vivo = false
      }
    }, [id, marcarSenior]),
  )

  // Pet em memória abre a tela Em memória (o pet sai da lista ativa).
  if (!pet && petsMemoria.some((p) => p.id === id)) {
    return <Redirect href={{ pathname: '/pet/[id]/memorial', params: { id: id ?? '' } }} />
  }

  if (!pet) {
    return (
      <View style={estilos.tela}>
        <Text style={estilos.vazio}>Pet não encontrado.</Text>
      </View>
    )
  }

  const petAtual = pet

  // Alerta do topo: a vacina atrasada mais antiga, ou a próxima em até 30 dias.
  const comDose = vacinas
    .map((v) => ({ v, dias: diasAte(v.proxima_dose) }))
    .filter((x): x is { v: (typeof vacinas)[number]; dias: number } => x.dias !== null)
    .sort((a, b) => a.dias - b.dias)
  const alerta = comDose.find((x) => x.dias <= 30)
  const textoAlerta = alerta
    ? alerta.dias < 0
      ? `${alerta.v.nome} vencida há ${Math.abs(alerta.dias)} dias`
      : alerta.dias === 0
        ? `${alerta.v.nome} vence hoje`
        : `${alerta.v.nome} vence em ${alerta.dias} dias`
    : null

  const pesoAtual = pesos.length ? pesos[pesos.length - 1].peso : petAtual.peso_atual
  const idade = idadeEmAnos(petAtual.nascimento)
  const raca = petAtual.raca || (petAtual.especie === 'gato' ? 'Gato' : 'Cão')
  const sexo = petAtual.sexo === 'femea' ? 'fêmea' : petAtual.sexo === 'macho' ? 'macho' : null
  const vacinasEmDia = vacinas.filter((v) => (diasAte(v.proxima_dose) ?? 0) >= 0).length
  const remediosAtivos = remedios.filter((r) => r.tipo !== 'suplemento' && emTratamentoHoje(r)).length

  function ir(pathname: '/pet/[id]/carteirinha' | '/pet/[id]/editar' | '/pet/[id]/medicamentos' | '/pet/[id]/peso' | '/pet/[id]/consultas' | '/pet/[id]/vacina/nova' | '/pet/[id]/consultas/nova' | '/pet/[id]/linha-do-tempo' | '/pet/[id]/partida' | '/pet/[id]/senior' | '/pet/[id]/viagem' | '/pet/[id]/selos' | '/pet/[id]/conquistas' | '/pet/[id]/retrospectiva' | '/pet/[id]/atualizacoes' | '/pet/[id]/diario' | '/pet/[id]/diario/registro' | '/pet/[id]/suplementos' | '/pet/[id]/saude' | '/pet/[id]/relatorio' | '/pet/[id]/corpo' | '/pet/[id]/alimentacao' | '/pet/[id]/validades' | '/pet/[id]/jornadas' | '/pet/[id]/escore' | '/pet/[id]/atividades' | '/pet/[id]/comportamento') {
    setMenuAberto(false)
    router.push({ pathname, params: { id: petAtual.id } })
  }

  function confirmarExclusao() {
    setMenuAberto(false)
    Alert.alert(
      `Excluir ${petAtual.nome}?`,
      'Isso apaga também as vacinas, remédios e compromissos deste pet. Não dá para desfazer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            const ok = await removerPet(petAtual.id)
            if (ok) router.back()
          },
        },
      ],
    )
  }

  function confirmarRemocaoVacina(vacinaId: string, nome: string) {
    Alert.alert(`Remover ${nome}?`, 'O registro de vacina será apagado.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => removerVacina(vacinaId) },
    ])
  }

  const cta =
    aba === 'Vacinas'
      ? { titulo: 'Registrar vacina', acao: () => ir('/pet/[id]/vacina/nova') }
      : aba === 'Peso'
        ? { titulo: 'Registrar peso', acao: () => ir('/pet/[id]/peso') }
        : { titulo: 'Registrar consulta', acao: () => ir('/pet/[id]/consultas/nova') }

  return (
    <View style={estilos.tela}>
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <View style={estilos.heroi}>
          {petAtual.foto_url ? (
            <Image source={{ uri: petAtual.foto_url }} style={estilos.foto} accessibilityLabel={`Foto de ${petAtual.nome}`} />
          ) : (
            <View style={estilos.retrato}>
              <Mascote especie={petAtual.especie} size={260} recorte />
            </View>
          )}

          <View style={estilos.topo}>
            <BotaoRedondo rotulo="Voltar" onPress={() => router.back()}>
              <ArrowLeft size={22} color={colors.black} />
            </BotaoRedondo>
            <View style={estilos.topoDireita}>
              <BotaoRedondo rotulo={`Compartilhar a carteirinha de ${petAtual.nome}`} onPress={() => router.push(`/pet/${petAtual.id}/compartilhar`)}>
                <Icone nome="compartilhar" size={19} />
              </BotaoRedondo>
              <BotaoRedondo rotulo="Mais opções" onPress={() => setMenuAberto(true)}>
                <Text style={estilos.mais}>⋯</Text>
              </BotaoRedondo>
            </View>
          </View>

        </View>

        <View style={estilos.corpo}>
          <AvisoLimitesPlano limites={limites?.dados ?? null} petId={id} />
          <AvisoOffline />
          <View style={estilos.linhaNome}>
            <View style={estilos.flex}>
              <Text style={estilos.nome} numberOfLines={1} accessibilityRole="header">
                {petAtual.nome}
              </Text>
              <Text style={estilos.subNome} numberOfLines={1}>
                {[raca, sexo, idade].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {textoAlerta ? (
              <Text style={[estilos.alerta, alerta && alerta.dias < 0 && estilos.alertaVencida]} numberOfLines={1}>
                {textoAlerta}
              </Text>
            ) : null}
          </View>

          <View style={estilos.resumo}>
            <Pressable accessibilityRole="button" accessibilityLabel="Ver peso" onPress={() => setAba('Peso')} style={estilos.resumoItem}>
              <Text style={estilos.resumoRotulo}>Peso</Text>
              <Text style={estilos.resumoValor} numberOfLines={1}>{pesoAtual ? `${formatarKg(Number(pesoAtual))} kg` : '—'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Ver vacinas" onPress={() => setAba('Vacinas')} style={estilos.resumoItem}>
              <Text style={estilos.resumoRotulo}>Vacinas</Text>
              <Text style={estilos.resumoValor} numberOfLines={1}>{vacinas.length ? `${vacinasEmDia} em dia` : '—'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Ver remédios" onPress={() => ir('/pet/[id]/medicamentos')} style={estilos.resumoItem}>
              <Text style={estilos.resumoRotulo}>Remédios</Text>
              <Text style={estilos.resumoValor} numberOfLines={1}>{remediosAtivos ? `${remediosAtivos} ${remediosAtivos === 1 ? 'ativo' : 'ativos'}` : 'Nenhum'}</Text>
            </Pressable>
          </View>

          {/* Selos de cuidado (BUSINESS.md 5.27): só os conquistados, sem pontos. */}
          <Tocavel accessibilityRole="button" accessibilityLabel={`Selos de cuidado: ${selos.size} de ${SELOS.length}`} onPress={() => ir('/pet/[id]/selos')} style={estilos.selos}>
            {SELOS.filter((s) => selos.has(s.chave)).map((s) => (
              <View key={s.chave} style={[estilos.selo, { backgroundColor: s.fundo }]}>
                <Icone nome="escudo" size={14} espessura={2} />
                <Text style={estilos.seloTexto}>{s.rotulo}</Text>
              </View>
            ))}
            {selos.size === 0 ? <Text style={estilos.selosVazio}>Selos de cuidado ›</Text> : <Text style={estilos.selosMais}>›</Text>}
          </Tocavel>

          <Tocavel accessibilityRole="button" accessibilityLabel="Conquistas e bordas da foto" onPress={() => ir('/pet/[id]/conquistas')} style={estilos.conquistas}>
            <AvatarPet especie={petAtual.especie} foto={petAtual.foto_url} size={36} borda={petAtual.borda} />
            <Text style={estilos.conquistasTexto}>Conquistas e bordas</Text>
            <Text style={estilos.selosMais}>›</Text>
          </Tocavel>
          <Tocavel accessibilityRole="button" accessibilityLabel="Retrospectiva do ano" onPress={() => ir('/pet/[id]/retrospectiva')} style={estilos.conquistas}>
            <View style={estilos.retroIcone}><Icone nome="coracao" size={18} cor={colors.premiumText} espessura={2} /></View>
            <Text style={estilos.conquistasTexto}>Retrospectiva do ano</Text>
            <Text style={estilos.selosMais}>›</Text>
          </Tocavel>

          <Tocavel
            accessibilityRole="button"
            accessibilityLabel={diarioHoje ? 'Diário de saúde: registrado hoje' : 'Diário de saúde: registrar o dia de hoje'}
            onPress={() => ir(diarioHoje === false && !somenteLeitura ? '/pet/[id]/diario/registro' : '/pet/[id]/diario')}
            style={[estilos.diario, diarioHoje ? estilos.diarioFeito : null]}
          >
            <View style={estilos.seniorIcone}>
              <Icone nome={diarioHoje ? 'check' : 'coracao'} size={20} cor={diarioHoje ? colors.successText : colors.primaryDeep} espessura={2.2} />
            </View>
            <View style={estilos.flex}>
              <Text style={estilos.diarioTitulo}>Diário de saúde</Text>
              <Text style={estilos.diarioSub}>
                {diarioHoje ? 'Registrado hoje' : `Como ${petAtual.sexo === 'femea' ? 'a' : 'o'} ${petAtual.nome} está hoje?`}
              </Text>
            </View>
            <Icone nome="seta" size={18} cor={colors.textMuted} />
          </Tocavel>

          {seniores.has(petAtual.id) ? (
            <Tocavel
              accessibilityRole="button"
              onPress={() => ir('/pet/[id]/senior')}
              style={estilos.senior}
            >
              <View style={estilos.seniorIcone}>
                <Icone nome="relogio" size={20} />
              </View>
              <View style={estilos.flex}>
                <Text style={estilos.seniorTitulo}>{petAtual.sexo === 'femea' ? 'A' : 'O'} {petAtual.nome} é sênior</Text>
                <Text style={estilos.seniorSub}>Rotina adaptada para a idade</Text>
              </View>
              <Text style={estilos.seniorSeta}>›</Text>
            </Tocavel>
          ) : null}

          <View style={estilos.abas} accessibilityRole="tablist">
            {ABAS.map((op) => {
              const ativa = op === aba
              return (
                <Pressable
                  key={op}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: ativa }}
                  onPress={() => setAba(op)}
                  style={[estilos.aba, ativa && estilos.abaAtiva]}
                >
                  <Text style={[estilos.abaTexto, ativa && estilos.abaTextoAtivo]}>{op}</Text>
                </Pressable>
              )
            })}
          </View>

          <Surgir key={aba}>
          {aba === 'Vacinas' ? (
            <View style={estilos.lista}>
              {vacinas.length === 0 ? (
                <Text style={estilos.vazio}>Nenhuma vacina registrada. Veja o calendário sugerido no menu ⋯.</Text>
              ) : null}
              {vacinas.map((vacina, i) => {
                const dose = rotuloDose(vacina.proxima_dose)
                const urgente = dose.urgencia === 'vencida' || dose.urgencia === 'hoje' || dose.urgencia === 'perto'
                const chip = vacina.proxima_dose ? (urgente ? dose.texto : 'Em dia') : null
                const corPonto = dose.urgencia === 'vencida' ? colors.healthText : urgente ? colors.warningText : colors.successText
                return (
                  <Surgir key={vacina.id} indice={i}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityHint="Segure para apagar"
                      onLongPress={() => confirmarRemocaoVacina(vacina.id, vacina.nome)}
                      style={[estilos.linha, i > 0 && estilos.divisoria]}
                    >
                      <View style={[estilos.ponto, { backgroundColor: corPonto }]} />
                      <View style={estilos.flex}>
                        <Text style={estilos.linhaTitulo} numberOfLines={1}>
                          {vacina.nome}
                        </Text>
                        <Text style={estilos.linhaSub}>
                          {vacina.proxima_dose ? `Próxima dose ${dataCurta(vacina.proxima_dose)}` : `Aplicada em ${dataCurta(vacina.aplicada_em)}`}
                          {porQuem(vacina.criado_por)}
                        </Text>
                      </View>
                      {chip ? (
                        <Text style={[estilos.chip, urgente ? estilos.chipPerto : estilos.chipEmDia, dose.urgencia === 'vencida' && estilos.chipVencida]}>{chip}</Text>
                      ) : null}
                    </Pressable>
                  </Surgir>
                )
              })}
            </View>
          ) : null}
          {aba === 'Vacinas' && !somenteLeitura ? (
            <Tocavel
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/pet/[id]/documentos-saude', params: { id: petAtual.id } })}
              style={estilos.lerCartao}
            >
              <View style={estilos.lerCartaoIcone}>
                <Icone nome="camera" size={20} cor={colors.primaryDeep} />
              </View>
              <View style={estilos.flex}>
                <Text style={estilos.linhaTitulo}>Ler o cartão de vacina</Text>
                <Text style={estilos.linhaSub}>Fotografe e o app preenche as doses</Text>
              </View>
              <Icone nome="seta" size={18} cor={colors.textMuted} />
            </Tocavel>
          ) : null}

          {aba === 'Peso' ? (
            <View style={estilos.lista}>
              {pesos.length > 1 ? <GraficoPeso registros={pesos} /> : null}
              {pesos.length === 0 ? <Text style={estilos.vazio}>Nenhum peso registrado ainda.</Text> : null}
              {[...pesos].reverse().slice(0, 3).map((registro, i) => (
                <Surgir key={registro.id} indice={i}>
                  <View style={[estilos.linha, i > 0 && estilos.divisoria]}>
                    <View style={[estilos.circulo, { backgroundColor: colors.healthSurface }]}>
                      <Icone nome="balanca" size={18} />
                    </View>
                    <View style={estilos.flex}>
                      <Text style={estilos.linhaTitulo}>{formatarKg(Number(registro.peso))} kg</Text>
                      <Text style={estilos.linhaSub}>Pesado em {dataCurta(registro.medido_em)}{porQuem(registro.criado_por)}</Text>
                    </View>
                  </View>
                </Surgir>
              ))}
              {pesos.length > 0 ? (
                <Pressable accessibilityRole="link" onPress={() => ir('/pet/[id]/peso')} hitSlop={8}>
                  <Text style={estilos.verTudo}>Ver o histórico de peso ›</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {aba === 'Consultas' ? (
            <View style={estilos.lista}>
              {consultas.length === 0 ? <Text style={estilos.vazio}>Nenhuma consulta registrada ainda.</Text> : null}
              {consultas.slice(0, 4).map((consulta, i) => (
                <Surgir key={consulta.id} indice={i}>
                  <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/consultas')} style={[estilos.linha, i > 0 && estilos.divisoria]}>
                    <View style={[estilos.circulo, { backgroundColor: colors.healthSurface }]}>
                      <Icone nome="relogio" size={18} />
                    </View>
                    <View style={estilos.flex}>
                      <Text style={estilos.linhaTitulo} numberOfLines={1}>
                        {consulta.motivo}
                      </Text>
                      <Text style={estilos.linhaSub} numberOfLines={1}>
                        {[dataCurta(consulta.realizada_em), consulta.local ?? consulta.veterinario].filter(Boolean).join(' · ')}
                        {porQuem(consulta.criado_por)}
                      </Text>
                    </View>
                  </Pressable>
                </Surgir>
              ))}
              {consultas.length > 0 ? (
                <Pressable accessibilityRole="link" onPress={() => ir('/pet/[id]/consultas')} hitSlop={8}>
                  <Text style={estilos.verTudo}>Ver todas as consultas ›</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          </Surgir>

          {/* Atalhos do pet (protótipo Pet): diário de saúde, remédios, carteirinha e compartilhar. */}
          <View style={estilos.atalhos}>
            {[
              { rotulo: 'Diário', descricao: diarioHoje ? 'Diário de saúde, já registrado hoje' : 'Diário de saúde, registrar hoje', icone: diarioHoje ? ('check' as const) : ('diario' as const), cor: diarioHoje ? colors.successText : colors.healthText, acao: () => ir(diarioHoje === false && !somenteLeitura ? '/pet/[id]/diario/registro' : '/pet/[id]/diario') },
              { rotulo: 'Remédios', icone: 'capsula' as const, cor: colors.healthText, acao: () => ir('/pet/[id]/medicamentos') },
              { rotulo: 'Carteirinha', icone: 'carteirinha' as const, cor: colors.premiumText, acao: () => ir('/pet/[id]/carteirinha') },
              { rotulo: 'Compartilhar', icone: 'compartilhar' as const, cor: colors.primaryDeep, acao: () => router.push(`/pet/${petAtual.id}/compartilhar`) },
            ].map((atalho) => (
              <Tocavel
                key={atalho.rotulo}
                accessibilityRole="button"
                accessibilityLabel={'descricao' in atalho ? atalho.descricao : atalho.rotulo}
                onPress={atalho.acao}
                estiloExterno={estilos.flex}
                style={estilos.atalho}
              >
                <Icone nome={atalho.icone} size={22} cor={atalho.cor} />
                <Text style={estilos.atalhoTexto} numberOfLines={1}>
                  {atalho.rotulo}
                </Text>
              </Tocavel>
            ))}
          </View>
        </View>
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario
          titulo={cta.titulo}
          desabilitado={somenteLeitura}
          icone={<Text style={estilos.ctaMais}>+</Text>}
          onPress={cta.acao}
        />
      </View>

      {/* Mais opções */}
      <Modal visible={menuAberto} transparent animationType="fade" onRequestClose={() => setMenuAberto(false)}>
        <Pressable style={estilos.fundoModal} onPress={() => setMenuAberto(false)} accessibilityLabel="Fechar menu">
          <View style={estilos.folha}>
            <Pressable accessibilityRole="button" disabled={semFicha} accessibilityState={{ disabled: semFicha }} onPress={() => ir('/pet/[id]/editar')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Editar {petAtual.nome}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/medicamentos')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Remédios e doses</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/suplementos')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Suplementos</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/saude')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Minha Saúde</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setMenuAberto(false)
                router.push({ pathname: '/cuidados', params: { petId: petAtual.id } })
              }}
              style={estilos.opcao}
            >
              <Text style={estilos.opcaoTexto}>Cuidados de hoje</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/alimentacao')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Alimentação</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/jornadas')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Jornadas</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/atividades')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Atividades e brincadeiras</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/escore')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Condição corporal</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/comportamento')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Comportamento</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/validades')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Validades</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/corpo')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Mapa corporal</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/relatorio')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Relatório veterinário</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/diario')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Diário de saúde</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/linha-do-tempo')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Linha do tempo</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setMenuAberto(false)
                router.push({ pathname: '/pet/[id]/documentos-saude', params: { id: petAtual.id } })
              }}
              style={estilos.opcao}
            >
              <Text style={estilos.opcaoTexto}>Documentos de saúde</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/viagem')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Checklist de viagem</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setMenuAberto(false)
                setCalendarioAberto(true)
              }}
              style={estilos.opcao}
            >
              <Text style={estilos.opcaoTexto}>Calendário sugerido de vacinas</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setMenuAberto(false)
                router.push({ pathname: '/pet-perdido', params: { pet: petAtual.id } })
              }}
              style={estilos.opcao}
            >
              <Text style={[estilos.opcaoTexto, estilos.opcaoPerigo]}>{petAtual.nome} sumiu</Text>
            </Pressable>
            {comunidade ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMenuAberto(false)
                  router.push({ pathname: '/comunidade/pet/[id]', params: { id: petAtual.id } })
                }}
                style={estilos.opcao}
              >
                <Text style={estilos.opcaoTexto}>Perfil público</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/atualizacoes')} style={estilos.opcao}>
              <Text style={estilos.opcaoTexto}>Atualizações e quem cuida</Text>
            </Pressable>
            {/* Só o titular registra a partida e apaga o pet (guarda compartilhada, BUSINESS.md 5.45). */}
            {petAtual.tutor_id === session?.user.id ? (
              <Pressable accessibilityRole="button" onPress={() => ir('/pet/[id]/partida')} style={estilos.opcao}>
                <Text style={estilos.opcaoTexto}>Registrar a partida</Text>
              </Pressable>
            ) : null}
            {petAtual.tutor_id === session?.user.id ? (
              <Pressable accessibilityRole="button" onPress={confirmarExclusao} style={estilos.opcao}>
                <Text style={[estilos.opcaoTexto, estilos.opcaoPerigo]}>Excluir {petAtual.nome}</Text>
              </Pressable>
            ) : null}
          </View>
        </Pressable>
      </Modal>

      {/* Calendário sugerido (por espécie e idade) */}
      <Modal visible={calendarioAberto} animationType="slide" onRequestClose={() => setCalendarioAberto(false)}>
        <View style={estilos.calendario}>
          <View style={estilos.calendarioTopo}>
            <Text style={estilos.calendarioTitulo}>Calendário sugerido</Text>
            <Pressable accessibilityRole="button" onPress={() => setCalendarioAberto(false)} hitSlop={10}>
              <Text style={estilos.fechar}>Fechar</Text>
            </Pressable>
          </View>
          <AbaCalendario />
        </View>
      </Modal>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  atalhos: { flexDirection: 'row', gap: 8, marginTop: 12 },
  atalho: { height: 72, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4, backgroundColor: colors.surface, ...shadow.card },
  atalhoTexto: { fontFamily: fontFamily.bold, fontSize: 12, color: colors.black },
  conteudo: { paddingBottom: 24 },
  // Versão 2: a foto ocupa o topo inteiro e a folha branca sobe por cima.
  heroi: { height: 340, backgroundColor: colors.primarySurface, overflow: 'hidden' },
  retrato: { position: 'absolute', left: 0, right: 0, bottom: 24, alignItems: 'center' },
  foto: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: '100%', height: '100%' },
  topo: {
    position: 'absolute',
    left: 24,
    right: 24,
    top: 56,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  topoDireita: { flexDirection: 'row', gap: 10 },
  botaoRedondo: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  mais: { fontSize: 22, lineHeight: 24, color: colors.black, fontFamily: fontFamily.bold },
  corpo: {
    marginTop: -32,
    paddingTop: 24,
    paddingHorizontal: 20,
    gap: 14,
    backgroundColor: colors.background,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
  },
  linhaNome: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 },
  subNome: { fontSize: 14, fontFamily: fontFamily.regular, color: colors.textMuted, marginTop: -2 },
  nome: {
    flex: 1,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -1.2,
    fontFamily: fontFamily.bold,
    color: colors.black,
  },
  alerta: {
    flexShrink: 1,
    fontSize: 12,
    fontFamily: fontFamily.bold,
    color: colors.warningText,
    backgroundColor: colors.warningSurface,
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  alertaVencida: { color: colors.healthText, backgroundColor: colors.healthSurface },
  // Versão 2: os números do pet em cartões brancos.
  resumo: { flexDirection: 'row', gap: 10 },
  resumoItem: { flex: 1, minWidth: 0, borderRadius: 22, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: colors.surface, ...shadow.card },
  resumoValor: { fontSize: 19, lineHeight: 24, fontFamily: fontFamily.bold, color: colors.black },
  resumoRotulo: { fontSize: 12, fontFamily: fontFamily.medium, color: colors.textMuted },
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 14 },
  selo: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10 },
  seloTexto: { fontFamily: fontFamily.bold, fontSize: 12, color: colors.black },
  conquistas: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  retroIcone: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.premiumSurface, alignItems: 'center', justifyContent: 'center' },
  conquistasTexto: { flex: 1, fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  selosVazio: { fontFamily: fontFamily.bold, fontSize: 13, color: '#566070' },
  selosMais: { fontFamily: fontFamily.bold, fontSize: 18, color: '#566070', paddingHorizontal: 4 },
  senior: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFF0C9', borderRadius: 26, padding: 12, marginTop: 14 },
  diario: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.primarySurface, borderRadius: 26, padding: 12, marginTop: 14 },
  diarioFeito: { backgroundColor: colors.successSurface },
  diarioTitulo: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  diarioSub: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.text },
  seniorIcone: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  seniorTitulo: { fontFamily: fontFamily.bold, fontSize: 16, color: '#4A3800' },
  seniorSub: { fontFamily: fontFamily.regular, fontSize: 13, color: '#8A6414' },
  seniorSeta: { fontFamily: fontFamily.bold, fontSize: 24, color: '#4A3800', paddingRight: 6 },
  // Abas em pílula: trilho cinza e a aba ativa branca.
  abas: { flexDirection: 'row', gap: 6, backgroundColor: '#E7EAF0', borderRadius: 999, padding: 4 },
  aba: { flex: 1, height: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  abaAtiva: { backgroundColor: colors.surface, ...shadow.card },
  abaTexto: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.textMuted },
  abaTextoAtivo: { color: colors.black, fontFamily: fontFamily.bold },
  lista: { backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden', paddingVertical: 4, ...shadow.card },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  ponto: { width: 12, height: 12, borderRadius: 6 },
  lerCartao: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.primarySurface, borderRadius: 24, padding: 14 },
  lerCartaoIcone: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  circulo: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  linhaTitulo: { fontSize: 16, fontFamily: fontFamily.semiBold, color: colors.black },
  linhaSub: { fontSize: 13, fontFamily: fontFamily.regular, color: colors.textMuted },
  chip: {
    fontSize: 12,
    fontFamily: fontFamily.bold,
    color: colors.black,
    backgroundColor: colors.white,
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipEmDia: { color: colors.successText, backgroundColor: colors.successSurface },
  chipPerto: { color: colors.warningText, backgroundColor: colors.warningSurface },
  chipVencida: { color: colors.healthText, backgroundColor: colors.healthSurface },
  vazio: { ...typography.caption, color: colors.textMuted, textAlign: 'center', paddingVertical: 12 },
  verTudo: { fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.primaryDeep, textAlign: 'center' },
  rodape: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, backgroundColor: colors.background },
  ctaMais: { fontFamily: fontFamily.regular, fontSize: 28, lineHeight: 32, color: colors.black },
  fundoModal: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  folha: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    paddingBottom: 36,
    gap: 8,
  },
  opcao: { backgroundColor: colors.background, borderRadius: 20, paddingVertical: 16, paddingHorizontal: 18 },
  opcaoTexto: { fontSize: 15, fontFamily: fontFamily.semiBold, color: colors.black },
  opcaoPerigo: { color: colors.danger },
  calendario: { flex: 1, backgroundColor: colors.background, paddingTop: 48 },
  calendarioTopo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  calendarioTitulo: { ...typography.h2, color: colors.black },
  fechar: { fontSize: 14, fontFamily: fontFamily.semiBold, color: colors.primaryDeep },
})
