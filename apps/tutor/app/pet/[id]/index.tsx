import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft } from 'phosphor-react-native/src/icons/ArrowLeft'
import { useLimitesPlano } from '../../../src/premium/useLimitesPlano'
import { AvisoLimitesPlano } from '../../../src/premium/AvisoLimitesPlano'
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Redirect, router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router'
import { useRecurso } from '../../../src/lib/configApp'
import { useAuth } from '../../../src/auth/AuthProvider'
import { carregarCuidadores, nomeAutor, type Cuidadores } from '../../../src/guarda/guarda'
import { Surgir, Tocavel } from '../../../src/components/Animacoes'
import { AvisoOffline } from '../../../src/components/AvisoOffline'
import {
  alturaRodape,
  Aviso,
  Etiqueta,
  GrupoLinhas,
  HeroiMarca,
  Linha,
  Lista,
  Numeros,
  RodapeFixo,
  SecaoRotulo,
  type Tom,
} from '../../../src/components/Design'
import { type NomeIcone } from '../../../src/components/Icone'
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

const ABAS = ['Geral', 'Saúde', 'Dia a dia', 'Docs'] as const
type Aba = (typeof ABAS)[number]

/** 'YYYY-MM-DD' -> 'DD/MM/AA'. */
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

type Entrada = { titulo: string; sub?: string | null; icone: NomeIcone; tom: Tom; acao: () => void; fim?: React.ReactNode }

/**
 * Tela do pet (redesenho, canvas "Pet: visão geral"): topo azul da marca com
 * os pets, a foto e o nome, e quatro abas. Geral destaca vacinas, remédios, peso e SOS;
 * Saúde, Dia a dia e Docs listam as telas de cada área, que antes ficavam
 * escondidas no menu ⋯. O ⋯ guarda só o raro (editar, pet sumiu, partida,
 * excluir). Uma ação escura por aba, fixa na base.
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
  const [aba, setAba] = useState<Aba>('Geral')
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
  const ehTitular = petAtual.tutor_id === session?.user.id

  // Alerta: a vacina atrasada mais antiga, ou a próxima em até 30 dias.
  const comDose = vacinas
    .map((v) => ({ v, dias: diasAte(v.proxima_dose) }))
    .filter((x): x is { v: (typeof vacinas)[number]; dias: number } => x.dias !== null)
    .sort((a, b) => a.dias - b.dias)
  const alerta = comDose.find((x) => x.dias <= 30)
  const textoAlerta = alerta
    ? alerta.dias < 0
      ? `${alerta.v.nome} atrasada ${Math.abs(alerta.dias)} ${Math.abs(alerta.dias) === 1 ? 'dia' : 'dias'}`
      : alerta.dias === 0
        ? `${alerta.v.nome} vence hoje`
        : `${alerta.v.nome} vence em ${alerta.dias} ${alerta.dias === 1 ? 'dia' : 'dias'}`
    : null

  const pesoAtual = pesos.length ? pesos[pesos.length - 1].peso : petAtual.peso_atual
  const idade = idadeEmAnos(petAtual.nascimento)
  const raca = petAtual.raca || (petAtual.especie === 'gato' ? 'Gato' : 'Cão')
  const sexo = petAtual.sexo === 'femea' ? 'fêmea' : petAtual.sexo === 'macho' ? 'macho' : null
  const remediosAtivos = remedios.filter((r) => r.tipo !== 'suplemento' && emTratamentoHoje(r)).length
  const suplementosAtivos = remedios.filter((r) => r.tipo === 'suplemento' && emTratamentoHoje(r)).length
  const proximaDose = comDose.find((x) => x.dias >= 0)
  const atrasadas = comDose.filter((x) => x.dias < 0).length
  const ultimaConsulta = consultas[0]

  /** Abre uma tela do pet: `irPara('peso')` -> /pet/<id>/peso. */
  function irPara(sub: string) {
    setMenuAberto(false)
    router.push(`/pet/${petAtual.id}/${sub}` as Href)
  }
  const diario = () => irPara(diarioHoje === false && !somenteLeitura ? 'diario/registro' : 'diario')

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

  // Cada aba mostra o principal; o resto fica num grupo que abre com um toque.
  const saude: Entrada[] = [
    { titulo: 'Remédios', sub: remediosAtivos ? `${remediosAtivos} em uso` : 'Nenhum em uso', icone: 'capsula', tom: 'saude', acao: () => irPara('medicamentos') },
    { titulo: 'Peso', sub: pesoAtual ? `${formatarKg(Number(pesoAtual))} kg` : 'Nenhum registro', icone: 'balanca', tom: 'saude', acao: () => irPara('peso') },
    {
      titulo: 'Consultas',
      sub: ultimaConsulta ? `Última: ${ultimaConsulta.motivo} · ${dataCurta(ultimaConsulta.realizada_em)}` : 'Nenhuma registrada',
      icone: 'cruz',
      tom: 'saude',
      acao: () => irPara('consultas'),
    },
    { titulo: 'Diário de saúde', sub: diarioHoje ? 'Registrado hoje' : 'Como está hoje?', icone: 'diario', tom: 'saude', acao: diario },
  ]
  const maisSaude: Entrada[] = [
    { titulo: 'Condições de saúde', sub: 'Alergias e acompanhamentos', icone: 'coracao', tom: 'saude', acao: () => irPara('saude') },
    { titulo: 'Exames e documentos', sub: 'Receitas, laudos e o cartão de vacina', icone: 'documento', tom: 'saude', acao: () => irPara('documentos-saude') },
    { titulo: 'Relatório para o veterinário', sub: 'PDF ou link com o que escolher', icone: 'documento', tom: 'saude', acao: () => irPara('relatorio') },
    { titulo: 'Suplementos', sub: suplementosAtivos ? `${suplementosAtivos} em uso` : 'Ômega, articulações, vitaminas', icone: 'capsula', tom: 'saude', acao: () => irPara('suplementos') },
    { titulo: 'Condição corporal', sub: 'Escore de 1 a 9', icone: 'balanca', tom: 'saude', acao: () => irPara('escore') },
    { titulo: 'Mapa do corpo', sub: 'Caroços, feridas e manchas', icone: 'mira', tom: 'saude', acao: () => irPara('corpo') },
  ]
  if (seniores.has(petAtual.id)) {
    maisSaude.push({ titulo: 'Qualidade de vida', sub: 'Avaliação mensal do pet sênior', icone: 'coracao', tom: 'saude', acao: () => irPara('qualidade-de-vida') })
  }

  const dia: Entrada[] = [
    { titulo: 'Alimentação', sub: 'Meta, refeições e "posso dar isso?"', icone: 'tigela', tom: 'dia', acao: () => irPara('alimentacao') },
    { titulo: 'Cuidados', sub: 'Banho, unhas, dentes e prevenção', icone: 'gota', tom: 'dia', acao: () => router.push({ pathname: '/cuidados', params: { petId: petAtual.id } }) },
    { titulo: 'Atividades', sub: 'Passeios e brincadeiras', icone: 'pata', tom: 'dia', acao: () => irPara('atividades') },
  ]
  const maisDia: Entrada[] = [
    { titulo: 'Jornadas', sub: 'Passo a passo para cada fase', icone: 'bandeira', tom: 'dia', acao: () => irPara('jornadas') },
    { titulo: 'Comportamento', sub: 'Diário, adestramento e socialização', icone: 'coracao', tom: 'dia', acao: () => irPara('comportamento') },
    { titulo: 'Despesas', sub: 'Quanto você gasta com o pet', icone: 'sacola', tom: 'dia', acao: () => router.push('/despesas') },
    { titulo: 'Viagem', sub: 'Checklist para viajar junto', icone: 'carro', tom: 'dia', acao: () => irPara('viagem') },
  ]

  const docs: Entrada[] = [
    { titulo: 'Carteirinha', sub: 'Cartão com as vacinas', icone: 'carteirinha', tom: 'roxo', acao: () => irPara('carteirinha') },
    { titulo: 'QR da coleira', sub: 'Quem achar o pet fala com você', icone: 'mira', tom: 'roxo', acao: () => irPara('qr') },
    { titulo: 'Ficha do pet', sub: 'Microchip, alergias e contatos', icone: 'documento', tom: 'roxo', acao: () => irPara('ficha') },
  ]
  const maisDocs: Entrada[] = [
    { titulo: 'Validades', sub: 'Remédios, rações e atestados', icone: 'relogio', tom: 'roxo', acao: () => irPara('validades') },
    { titulo: 'Cartão do pet', sub: 'Imagem para compartilhar', icone: 'camera', tom: 'roxo', acao: () => irPara('cartao') },
    { titulo: 'Compartilhar', sub: 'Carteirinha, ficha ou família', icone: 'compartilhar', tom: 'roxo', acao: () => irPara('compartilhar') },
  ]

  const memorias: Entrada[] = [
    { titulo: 'Atualizações e quem cuida', sub: 'O que a família registrou', icone: 'pessoas', tom: 'azul', acao: () => irPara('atualizacoes') },
    { titulo: 'Álbum', sub: 'Fotos do pet', icone: 'camera', tom: 'atencao', acao: () => irPara('album') },
    { titulo: 'Linha do tempo', sub: 'Marcos da vida', icone: 'relogio', tom: 'atencao', acao: () => irPara('linha-do-tempo') },
    {
      titulo: 'Conquistas e selos',
      sub: selos.size ? `${selos.size} de ${SELOS.length} selos de cuidado` : 'Bordas para a foto',
      icone: 'escudo',
      tom: 'atencao',
      acao: () => irPara('conquistas'),
    },
    { titulo: 'Resumo do mês', sub: 'Peso, gastos e o que vence', icone: 'balanca', tom: 'atencao', acao: () => irPara('resumo-mensal') },
    { titulo: 'Retrospectiva do ano', sub: 'O ano em números', icone: 'coracao', tom: 'atencao', acao: () => irPara('retrospectiva') },
  ]

  const linhas = (itens: Entrada[]) => itens.map((e) => <Linha key={e.titulo} titulo={e.titulo} sub={e.sub} icone={e.icone} tom={e.tom} direita={e.fim} onPress={e.acao} />)
  const lista = (itens: Entrada[]) => <Lista>{linhas(itens)}</Lista>

  const cta =
    aba === 'Geral'
      ? { titulo: diarioHoje ? 'Ver o diário de hoje' : 'Registrar como foi o dia', acao: diario }
      : aba === 'Saúde'
        ? { titulo: 'Registrar vacina', acao: () => irPara('vacina/nova') }
        : aba === 'Dia a dia'
          ? { titulo: 'Registrar refeição', acao: () => irPara('alimentacao/refeicao') }
          : { titulo: 'Compartilhar o pet', acao: () => irPara('compartilhar') }

  return (
    <View style={estilos.tela}>
      <ScrollView contentContainerStyle={{ paddingBottom: alturaRodape() + 12 }} showsVerticalScrollIndicator={false}>
        <HeroiMarca style={estilos.heroi}>
          <View style={estilos.topo}>
            <BotaoRedondo rotulo="Voltar" onPress={() => router.back()}>
              <ArrowLeft size={22} color={colors.black} />
            </BotaoRedondo>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={estilos.flex} contentContainerStyle={estilos.chips}>
              {pets.map((p) => {
                const ativo = p.id === petAtual.id
                return (
                  <Tocavel
                    key={p.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ativo }}
                    accessibilityLabel={ativo ? p.nome : `Ver ${p.nome}`}
                    onPress={() => (ativo ? undefined : router.replace({ pathname: '/pet/[id]', params: { id: p.id } }))}
                    style={[estilos.chip, ativo && estilos.chipAtivo]}
                  >
                    <AvatarPet especie={p.especie} foto={p.foto_url} size={28} borda={p.borda} />
                    <Text style={[estilos.chipTexto, ativo && { color: colors.white }]} numberOfLines={1}>{p.nome}</Text>
                  </Tocavel>
                )
              })}
            </ScrollView>
            <BotaoRedondo rotulo="Mais opções" onPress={() => setMenuAberto(true)}>
              <Text style={estilos.mais}>⋯</Text>
            </BotaoRedondo>
          </View>

          <Surgir style={estilos.identidade}>
            <View style={estilos.avatar}>
              <AvatarPet especie={petAtual.especie} foto={petAtual.foto_url} size={72} borda={petAtual.borda} />
            </View>
            <View style={estilos.flex}>
              <Text style={estilos.nome} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} accessibilityRole="header">
                {petAtual.nome}
              </Text>
              <Text style={estilos.subNome} numberOfLines={1}>
                {[raca, sexo, idade].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {seniores.has(petAtual.id) ? <Etiqueta texto="Sênior" tom="atencao" /> : null}
          </Surgir>
        </HeroiMarca>

        <View style={estilos.corpo}>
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
                  <Text style={[estilos.abaTexto, ativa && estilos.abaTextoAtivo]} numberOfLines={1}>{op}</Text>
                </Pressable>
              )
            })}
          </View>

          <AvisoLimitesPlano limites={limites?.dados ?? null} petId={id} />
          <AvisoOffline />

          <Surgir key={aba} style={estilos.secao}>
            {aba === 'Geral' ? (
              <>
                {textoAlerta && alerta ? (
                  <Aviso
                    titulo={textoAlerta}
                    sub={alerta.v.proxima_dose ? `Data: ${dataCurta(alerta.v.proxima_dose)}` : null}
                    tom={alerta.dias < 0 ? 'perigo' : 'atencao'}
                    acao={somenteLeitura ? undefined : 'Registrar'}
                    onAcao={() => irPara('vacina/nova')}
                  />
                ) : null}
                <Numeros
                  itens={[
                    {
                      rotulo: 'Vacinas',
                      valor: atrasadas ? `${atrasadas} ${atrasadas === 1 ? 'atrasada' : 'atrasadas'}` : proximaDose ? dataCurta(proximaDose.v.proxima_dose).slice(0, 5) : '—',
                      sub: atrasadas ? 'Ver quais' : proximaDose ? `Próxima: ${proximaDose.v.nome}` : vacinas.length ? 'Nenhuma marcada' : 'Nenhuma registrada',
                      tom: atrasadas ? 'perigo' : undefined,
                      onPress: () => setAba('Saúde'),
                    },
                    { rotulo: 'Remédios', valor: remediosAtivos ? `${remediosAtivos} em uso` : 'Nenhum', sub: remediosAtivos ? 'Ver as doses' : 'Adicionar', onPress: () => irPara('medicamentos') },
                    { rotulo: 'Peso', valor: pesoAtual ? `${formatarKg(Number(pesoAtual))} kg` : '—', sub: pesos.length ? `Em ${dataCurta(pesos[pesos.length - 1].medido_em)}` : 'Registrar', onPress: () => irPara('peso') },
                    { rotulo: 'Emergência', valor: 'SOS', sub: 'Clínica e socorro', tom: 'perigo', onPress: () => router.push('/sos') },
                  ]}
                />
                {seniores.has(petAtual.id) ? (
                  <Lista>
                    <Linha titulo={`${petAtual.sexo === 'femea' ? 'A' : 'O'} ${petAtual.nome} é sênior`} sub="Rotina adaptada para a idade" icone="relogio" tom="atencao" onPress={() => irPara('senior')} />
                  </Lista>
                ) : null}
                <GrupoLinhas titulo="Memórias e família" sub="Álbum, conquistas e quem cuida" icone="camera" tom="atencao">
                  {linhas(memorias)}
                </GrupoLinhas>
              </>
            ) : null}

            {aba === 'Saúde' ? (
              <>
                <SecaoRotulo texto="Vacinas" />
                <Lista>
                  {vacinas.length === 0 ? (
                    <Linha titulo="Nenhuma vacina registrada" sub="Veja o calendário sugerido para a idade" icone="vacina" tom="saude" onPress={() => setCalendarioAberto(true)} />
                  ) : null}
                  {vacinas.map((vacina) => {
                    const dose = rotuloDose(vacina.proxima_dose)
                    const urgente = dose.urgencia === 'vencida' || dose.urgencia === 'hoje' || dose.urgencia === 'perto'
                    return (
                      <Pressable
                        key={vacina.id}
                        accessibilityRole="button"
                        accessibilityHint="Segure para apagar"
                        onLongPress={() => confirmarRemocaoVacina(vacina.id, vacina.nome)}
                      >
                        <Linha
                          titulo={vacina.nome}
                          sub={`${vacina.proxima_dose ? `Próxima dose ${dataCurta(vacina.proxima_dose)}` : `Aplicada em ${dataCurta(vacina.aplicada_em)}`}${porQuem(vacina.criado_por)}`}
                          direita={
                            vacina.proxima_dose ? (
                              <Etiqueta texto={urgente ? dose.texto : 'Em dia'} tom={dose.urgencia === 'vencida' ? 'perigo' : urgente ? 'atencao' : 'ok'} />
                            ) : null
                          }
                        />
                      </Pressable>
                    )
                  })}
                </Lista>
                <Lista>
                  {somenteLeitura ? null : (
                    <Linha titulo="Ler o cartão de vacina" sub="Fotografe e o app preenche as doses" icone="camera" tom="azul" onPress={() => irPara('documentos-saude')} />
                  )}
                  <Linha titulo="Calendário sugerido" sub="Vacinas para a espécie e a idade" icone="vacina" tom="azul" onPress={() => setCalendarioAberto(true)} />
                </Lista>
                {pesos.length > 1 ? (
                  <View style={estilos.grafico}>
                    <GraficoPeso registros={pesos} />
                  </View>
                ) : null}
                {lista(saude)}
                <GrupoLinhas titulo="Mais da saúde" sub="Exames, alergias e relatório para o vet" icone="documento" tom="saude">
                  {linhas(maisSaude)}
                </GrupoLinhas>
              </>
            ) : null}

            {aba === 'Dia a dia' ? (
              <>
                {lista(dia)}
                <GrupoLinhas titulo="Mais do dia a dia" sub="Jornadas, comportamento, despesas e viagem" icone="grade" tom="dia">
                  {linhas(maisDia)}
                </GrupoLinhas>
              </>
            ) : null}
            {aba === 'Docs' ? (
              <>
                {lista(docs)}
                <GrupoLinhas titulo="Mais documentos" sub="Validades, cartão e compartilhar" icone="grade" tom="roxo">
                  {linhas(maisDocs)}
                </GrupoLinhas>
              </>
            ) : null}
          </Surgir>
        </View>
      </ScrollView>

      <RodapeFixo titulo={cta.titulo} desabilitado={somenteLeitura && aba !== 'Docs'} onPress={cta.acao} />

      {/* Mais opções: só o que é raro. */}
      <Modal visible={menuAberto} transparent animationType="fade" onRequestClose={() => setMenuAberto(false)}>
        <Pressable style={estilos.fundoModal} onPress={() => setMenuAberto(false)} accessibilityLabel="Fechar menu">
          <View style={estilos.folha}>
            <Lista>
              {semFicha ? null : <Linha titulo={`Editar ${petAtual.nome}`} icone="lapis" tom="neutro" onPress={() => irPara('editar')} />}
              <Linha
                titulo={`${petAtual.nome} sumiu`}
                sub="Avisar quem está perto"
                icone="alerta"
                tom="perigo"
                onPress={() => {
                  setMenuAberto(false)
                  router.push({ pathname: '/pet-perdido', params: { pet: petAtual.id } })
                }}
              />
              {comunidade ? (
                <Linha
                  titulo="Perfil público"
                  icone="pessoas"
                  tom="neutro"
                  onPress={() => {
                    setMenuAberto(false)
                    router.push({ pathname: '/comunidade/pet/[id]', params: { id: petAtual.id } })
                  }}
                />
              ) : null}
              {/* Só o titular registra a partida e apaga o pet (guarda compartilhada, BUSINESS.md 5.45). */}
              {ehTitular ? <Linha titulo="Registrar a partida" icone="coracao" tom="roxo" onPress={() => irPara('partida')} /> : null}
              {ehTitular ? <Linha titulo={`Excluir ${petAtual.nome}`} icone="alerta" tom="perigo" onPress={confirmarExclusao} /> : null}
            </Lista>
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
  heroi: { paddingBottom: 40 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  botaoRedondo: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mais: { fontSize: 22, lineHeight: 24, color: colors.black, fontFamily: fontFamily.bold },
  chips: { gap: 8, paddingVertical: 4, paddingHorizontal: 2 },
  chip: {
    height: 38,
    borderRadius: 19,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 5,
    paddingRight: 12,
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  chipAtivo: { backgroundColor: colors.black },
  chipTexto: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.black, maxWidth: 100 },
  identidade: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 16 },
  avatar: { borderRadius: 40, borderWidth: 4, borderColor: colors.white, ...shadow.floating },
  nome: { fontFamily: fontFamily.extraBold, fontSize: 30, lineHeight: 36, letterSpacing: -0.6, color: colors.black },
  subNome: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.primaryDark, marginTop: 2 },
  corpo: { paddingHorizontal: 20, gap: 14 },
  secao: { gap: 14 },
  abas: { flexDirection: 'row', gap: 4, backgroundColor: colors.border, borderRadius: 999, padding: 4 },
  aba: { flex: 1, height: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  abaAtiva: { backgroundColor: colors.surface },
  abaTexto: { fontSize: 13, fontFamily: fontFamily.semiBold, color: colors.textMuted },
  abaTextoAtivo: { color: colors.black, fontFamily: fontFamily.extraBold },
  grafico: { backgroundColor: colors.surface, borderRadius: 24, padding: 12 },
  vazio: { ...typography.caption, color: colors.textMuted, textAlign: 'center', paddingVertical: 12 },
  fundoModal: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  folha: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    paddingBottom: 36,
  },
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
