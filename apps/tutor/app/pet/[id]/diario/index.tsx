import { PILULA, Aviso, Etiqueta, Linha, Lista, RotuloCampo, SecaoRotulo } from '../../../../src/components/Design'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../../src/auth/AuthProvider'
import { Surgir } from '../../../../src/components/Animacoes'
import { AvisoOffline } from '../../../../src/components/AvisoOffline'
import { useAoEnviar } from '../../../../src/offline/useAoEnviar'
import { BotaoPrimario } from '../../../../src/components/BotaoPrimario'
import { ControleSegmentado } from '../../../../src/components/ControleSegmentado'
import { HeroiOnda } from '../../../../src/components/HeroiOnda'
import { carregarCuidadores, nomeAutor, type Cuidadores } from '../../../../src/guarda/guarda'
import { mensagemDeErro } from '../../../../src/lib/cacheOffline'
import { textoDeErro } from '../../../../src/lib/erros'
import { usePets } from '../../../../src/pets/PetsProvider'
import { useLimitesPlano } from '../../../../src/premium/useLimitesPlano'
import { carregarDiario } from '../../../../src/saude/diario'
import { HORARIOS_LEMBRETE_DIARIO, alertasDoDiario, orientacaoAlertas } from '../../../../src/saude/diarioAlertas'
import { carregarLembreteDiario, definirLembreteDiario } from '../../../../src/saude/diarioLembrete'
import {
  AVISO_DIARIO,
  ORDEM_GRAFICOS,
  diaMes,
  diasSeguidos,
  isoLocal,
  resumoDoDia,
  serieIndicador,
  somarDiasIso,
  type RegistroDiario,
} from '../../../../src/saude/diarioRegras'
import { GraficoDiario, LegendaDiario } from '../../../../src/saude/GraficoDiario'
import { colors } from '../../../../src/theme/colors'
import { fontFamily } from '../../../../src/theme/typography'

const PERIODOS = [
  { rotulo: 'Semana', dias: 7 },
  { rotulo: 'Mês', dias: 30 },
] as const

/**
 * Diário de saúde do pet: estado de hoje, gráficos por indicador na semana
 * ou no mês e os últimos dias registrados. Só mostra o que o tutor anotou,
 * sem interpretar.
 */
export default function TelaDiario() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const { pets } = usePets()
  const limites = useLimitesPlano()
  const pet = pets.find((p) => p.id === id) ?? null
  const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(id) === true
  const hoje = isoLocal(new Date())

  const [registros, setRegistros] = useState<RegistroDiario[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [periodo, setPeriodo] = useState(0)
  const [cuidadores, setCuidadores] = useState<Cuidadores | null>(null)
  // undefined = ainda carregando; null = desligado; 'HH:MM' = ligado.
  const [lembrete, setLembrete] = useState<string | null | undefined>(undefined)
  const [mudandoLembrete, setMudandoLembrete] = useState(false)

  // Recarrega ao voltar do registro do dia.
  useFocusEffect(
    useCallback(() => {
      if (!id) return
      let vivo = true
      carregarDiario(id, somarDiasIso(isoLocal(new Date()), -29)).then(
        (lista) => {
          if (!vivo) return
          setRegistros(lista)
          setErro(null)
        },
        (e) => vivo && setErro(mensagemDeErro(textoDeErro(e))),
      )
      carregarCuidadores(id).then((c) => vivo && setCuidadores(c), () => undefined)
      carregarLembreteDiario(id).then((l) => vivo && setLembrete(l?.horario ?? null), () => undefined)
      return () => {
        vivo = false
      }
    }, [id]),
  )

  useAoEnviar(() => {
    if (id) carregarDiario(id, somarDiasIso(isoLocal(new Date()), -29)).then(setRegistros, () => undefined)
  })

  if (!pet) return <View style={estilos.tela} />

  const lista = registros ?? []
  const deHoje = lista.find((r) => r.data === hoje) ?? null
  const seguidos = diasSeguidos(lista, hoje)
  const dias = PERIODOS[periodo].dias
  const abrir = (data?: string) => router.push({ pathname: '/pet/[id]/diario/registro', params: data ? { id: pet.id, data } : { id: pet.id } })
  // " · por Ana" só quando o pet é dividido e foi outra pessoa que registrou.
  const alertas = alertasDoDiario(lista, hoje)

  function mudarLembrete(horario: string | null) {
    if (!pet || mudandoLembrete) return
    setMudandoLembrete(true)
    definirLembreteDiario(pet, horario, deHoje != null)
      .then(() => setLembrete(horario), (e) => Alert.alert('Não deu para salvar o lembrete', mensagemDeErro(textoDeErro(e))))
      .finally(() => setMudandoLembrete(false))
  }

  const porQuem = (autor?: string | null) =>
    cuidadores?.pessoas.length && autor && autor !== session?.user.id ? ` · por ${nomeAutor(autor, session?.user.id, cuidadores)}` : ''

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="diario" subtitulo={pet.nome} titulo="Diário de saúde" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <AvisoOffline />

        {registros == null && !erro ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : null}

        {erro && registros == null ? <Text style={estilos.erro}>{erro}</Text> : null}

        {registros != null ? (
          <>
            <Lista>
              <Linha
                icone={deHoje ? 'check' : 'lapis'}
                tom={deHoje ? 'ok' : 'azul'}
                titulo={deHoje ? 'Registrado hoje' : 'Hoje ainda sem registro'}
                sub={deHoje ? (deHoje.pendente ? 'Aguardando envio' : resumoDoDia(deHoje) || 'Toque para ver') : `Leva menos de um minuto contar como ${pet.sexo === 'femea' ? 'a' : 'o'} ${pet.nome} está.`}
                direita={seguidos > 1 ? <Etiqueta texto={`${seguidos} dias seguidos`} tom="ok" /> : undefined}
                rotuloAcessivel={deHoje ? 'Hoje já tem registro. Toque para editar.' : 'Hoje ainda sem registro. Toque para registrar.'}
                onPress={somenteLeitura && !deHoje ? undefined : () => abrir()}
              />
            </Lista>

            {alertas.length > 0 ? (
              <View style={estilos.alerta} accessibilityRole="alert">
                <Text style={estilos.alertaTitulo}>Vale conversar com o veterinário</Text>
                {alertas.map((a) => (
                  <View key={a.chave}>
                    <Text style={estilos.alertaItem}>{a.titulo}</Text>
                    <Text style={estilos.alertaDetalhe}>{a.detalhe}</Text>
                  </View>
                ))}
                <Text style={estilos.alertaDetalhe}>{orientacaoAlertas(alertas)}</Text>
                <View style={estilos.alertaAcoes}>
                  <Pressable accessibilityRole="button" onPress={() => router.push('/mapa')} style={estilos.alertaBotao}>
                    <Text style={estilos.alertaBotaoTexto}>Ver clínicas</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/pet/[id]/relatorio', params: { id: pet.id } })} style={estilos.alertaBotao}>
                    <Text style={estilos.alertaBotaoTexto}>Relatório</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Emergência: abrir o SOS" onPress={() => router.push('/sos')} style={[estilos.alertaBotao, estilos.alertaSos]}>
                    <Text style={[estilos.alertaBotaoTexto, estilos.alertaSosTexto]}>SOS</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <ControleSegmentado opcoes={PERIODOS.map((p) => p.rotulo)} ativo={periodo} onSelecionar={setPeriodo} />

            {lista.length === 0 ? (
              <Text style={estilos.vazio}>
                Os gráficos aparecem aqui conforme você registra os dias. Com alguns registros já dá para mostrar a evolução ao veterinário.
              </Text>
            ) : (
              <>
                <LegendaDiario />
                {ORDEM_GRAFICOS.map((g, i) => (
                  <Surgir key={`${g.chave}-${dias}`} indice={i}>
                    <GraficoDiario rotulo={g.rotulo} serie={serieIndicador(lista, g.chave, hoje, dias)} />
                  </Surgir>
                ))}

                <SecaoRotulo texto="Últimos registros" />
                <Lista>
                  {lista.slice(0, 10).map((r) => (
                    <Linha
                      key={r.id}
                      icone="calendario"
                      titulo={r.data === hoje ? 'Hoje' : diaMes(r.data)}
                      sub={[resumoDoDia(r), [r.observacao, porQuem(r.criado_por).replace(' · ', '')].filter(Boolean).join(' · ')].filter(Boolean).join('\n')}
                      linhasSub={3}
                      onPress={() => abrir(r.data)}
                    />
                  ))}
                </Lista>
              </>
            )}

            {lembrete !== undefined && !somenteLeitura ? (
              <View style={estilos.lembrete}>
                <RotuloCampo texto="Lembrar de preencher todo dia" />
                <View style={estilos.lembretePills} accessibilityRole="radiogroup">
                  {[null, ...HORARIOS_LEMBRETE_DIARIO].map((h) => (
                    <Pressable
                      key={h ?? 'nao'}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: lembrete === h, disabled: mudandoLembrete }}
                      disabled={mudandoLembrete}
                      onPress={() => mudarLembrete(h)}
                      style={[estilos.pill, lembrete === h && estilos.pillAtiva]}
                    >
                      <Text style={[estilos.pillTexto, lembrete === h && estilos.pillTextoAtivo]}>{h ?? 'Não lembrar'}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            <Aviso tom="azul" icone="estetoscopio" titulo={AVISO_DIARIO} />
          </>
        ) : null}
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario titulo={deHoje ? 'Editar o dia de hoje' : 'Registrar hoje'} desabilitado={somenteLeitura || registros == null} onPress={() => abrir()} />
      </View>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  centro: { paddingVertical: 60, alignItems: 'center' },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center', paddingVertical: 40 },
  vazio: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21, color: colors.textMuted, textAlign: 'center', paddingVertical: 28, paddingHorizontal: 8 },
  alerta: { backgroundColor: colors.warningSurface, borderRadius: 24, padding: 16, gap: 8 },
  alertaTitulo: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  alertaItem: { fontFamily: fontFamily.semiBold, fontSize: 14, lineHeight: 20, color: colors.black },
  alertaDetalhe: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.text },
  alertaAcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  alertaBotao: { minHeight: 44, justifyContent: 'center', borderRadius: 22, paddingHorizontal: 16, backgroundColor: colors.white },
  alertaBotaoTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  alertaSos: { backgroundColor: colors.emergency },
  alertaSosTexto: { color: colors.white },
  lembrete: { gap: 8 },
  lembretePills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: PILULA.base,
  pillAtiva: PILULA.ativa,
  pillTexto: PILULA.texto,
  pillTextoAtivo: PILULA.textoAtivo,
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
})
