import { useCallback, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../src/auth/AuthProvider'
import { Aviso, Linha, Lista, Numeros, PILULA, SecaoRotulo, TextoFim } from '../../../src/components/Design'
import { EstadoTela } from '../../../src/components/EstadoTela'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { reais, ROTULO_CATEGORIA } from '../../../src/despesas/categorias'
import { textoDeErro } from '../../../src/lib/erros'
import { useEstadoPlano } from '../../../src/lib/plano'
import { usePets } from '../../../src/pets/PetsProvider'
import { comparar, mesesDoResumo, rotuloMes, type ResumoMes } from '../../../src/pets/resumoMensal'
import { carregarResumoMes } from '../../../src/pets/resumoMensalDados'
import { irParaPremium } from '../../../src/premium/convite'
import { dataParaExibicao } from '../../../src/saude/types'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'

const numero = (n: number, casas: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: casas })

/** Os quadros do mês, só com o que aconteceu. A comparação entra no Premium. */
function quadros(r: ResumoMes, premium: boolean): { rotulo: string; valor: string; sub: string | null }[] {
  const a = r.atual
  const antes = r.anterior
  const contagem = (rotulo: string, agora: number, anterior: number) =>
    agora > 0 || (premium && anterior > 0) ? [{ rotulo, valor: String(agora), sub: premium ? comparar(agora, anterior, r.mes) : null }] : []
  return [
    ...(a.peso !== null
      ? [{ rotulo: 'Peso', valor: `${numero(a.peso, 2)} kg`, sub: premium && r.variacaoPeso !== null ? (r.variacaoPeso === 0 ? 'Sem mudança' : `${r.variacaoPeso > 0 ? '+' : '-'}${numero(Math.abs(r.variacaoPeso), 2)} kg desde a anterior`) : null }]
      : []),
    ...contagem('Passeios', a.passeios, antes.passeios),
    ...(a.distanciaM >= 100 ? [{ rotulo: 'Distância', valor: `${numero(a.distanciaM / 1000, 1)} km`, sub: premium && antes.distanciaM >= 100 ? `Antes: ${numero(antes.distanciaM / 1000, 1)} km` : null }] : []),
    ...contagem('Doses dadas', a.doses, antes.doses),
    ...contagem('Dias no diário', a.diasDiario, antes.diasDiario),
    ...contagem('Vacinas', a.vacinas, antes.vacinas),
    ...contagem('Vermífugos', a.vermifugos, antes.vermifugos),
    ...contagem('Consultas', a.consultas, antes.consultas),
  ]
}

/**
 * Resumo do mês do pet. Grátis: os números do mês atual. Premium: comparação
 * com o mês anterior, gastos por categoria, o que vence em 30 dias e os
 * últimos 12 meses.
 */
export default function TelaResumoMensal() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { user } = useAuth()
  const { pets, carregando } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null
  const plano = useEstadoPlano()
  const premium = plano.plano === 'premium'
  const meses = mesesDoResumo(pet ?? {})
  const [escolhido, setEscolhido] = useState<string | null>(null)
  const mes = premium && escolhido && meses.includes(escolhido) ? escolhido : meses[0]!
  const petId = pet?.id ?? null
  const tutorId = user?.id ?? null
  const chave = `${petId}:${tutorId}:${mes}`
  const [lido, setLido] = useState<{ chave: string; resumo: ResumoMes; semPasseios: boolean } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)

  useFocusEffect(
    useCallback(() => {
      if (!petId) return
      let vivo = true
      setErro(null)
      carregarResumoMes(petId, tutorId, mes).then(
        (r) => vivo && setLido({ ...r, chave: `${petId}:${tutorId}:${mes}` }),
        (e) => vivo && setErro(textoDeErro(e)),
      )
      return () => {
        vivo = false
      }
      // A tentativa refaz a busca quando o tutor toca em Tentar de novo.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [petId, tutorId, mes, tentativa]),
  )

  const atual = lido?.chave === chave ? lido : null
  const resumo = atual?.resumo ?? null
  const itens = resumo ? quadros(resumo, premium) : []

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="balanca" titulo="Resumo do mês" subtitulo={pet?.nome ?? 'Pet'} />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        {!pet ? (
          carregando ? <EstadoTela tipo="carregando" texto="Carregando pet" /> : <EstadoTela tipo="vazio" titulo="Pet não encontrado" texto="Volte à lista de pets." />
        ) : (
          <>
            {premium && meses.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.meses} accessibilityRole="radiogroup" accessibilityLabel="Mês do resumo">
                {meses.map((m) => (
                  <Pressable key={m} accessibilityRole="radio" accessibilityState={{ checked: m === mes }} onPress={() => setEscolhido(m)} style={[PILULA.base, m === mes && PILULA.ativa]}>
                    <Text style={[PILULA.texto, m === mes && PILULA.textoAtivo]}>{rotuloMes(m)}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <Text style={estilos.mes}>{rotuloMes(mes)}</Text>
            )}

            {erro ? (
              <EstadoTela tipo="erro" texto={erro} onTentar={() => setTentativa((n) => n + 1)} />
            ) : !resumo || plano.carregando ? (
              <EstadoTela tipo="carregando" texto="Reunindo os registros do mês" />
            ) : (
              <>
                {itens.length > 0 ? <Numeros itens={itens} /> : <EstadoTela tipo="vazio" titulo="Nada registrado neste mês" texto={`Peso, passeios, vacinas e doses de ${pet.nome} aparecem aqui conforme você registra.`} />}
                {atual?.semPasseios ? <Text style={estilos.nota}>Não deu para ler os passeios deste aparelho agora.</Text> : null}

                {premium ? (
                  <>
                    {resumo.vencimentos.length > 0 ? (
                      <>
                        <SecaoRotulo texto="Próximos 30 dias" />
                        <Lista>
                          {resumo.vencimentos.map((v) => (
                            <Linha key={`${v.texto}-${v.data}`} titulo={v.texto} sub={v.atrasado ? `Venceu em ${dataParaExibicao(v.data)}` : dataParaExibicao(v.data)} icone={v.atrasado ? 'alerta' : 'relogio'} tom={v.atrasado ? 'perigo' : 'azul'} />
                          ))}
                        </Lista>
                      </>
                    ) : null}
                    {resumo.gastos.length > 0 ? (
                      <>
                        <SecaoRotulo texto="Gastos do mês" />
                        <Lista>
                          <Linha titulo="Total" sub={resumo.anterior.gastoCentavos > 0 ? `Mês anterior: ${reais(resumo.anterior.gastoCentavos)}` : undefined} icone="sacola" tom="dia" direita={<TextoFim texto={reais(resumo.atual.gastoCentavos)} />} />
                          {resumo.gastos.map((g) => (
                            <Linha key={g.categoria} titulo={ROTULO_CATEGORIA[g.categoria] ?? 'Outros'} direita={<TextoFim texto={reais(g.centavos)} />} />
                          ))}
                        </Lista>
                        <Text style={estilos.nota}>Só entram as despesas ligadas a {pet.nome}.</Text>
                      </>
                    ) : null}
                  </>
                ) : plano.erro ? (
                  <Aviso titulo="Não deu para confirmar seu plano" sub="Mostrando só os números do mês." acao="Tentar" onAcao={plano.recarregar} />
                ) : (
                  <Aviso tom="roxo" titulo="Veja o resumo completo" sub="Comparação com o mês anterior, gastos, o que vence em 30 dias e os últimos 12 meses." acao="Conhecer" onAcao={() => irParaPremium('resumo_mes')} />
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 14 },
  meses: { gap: 8 },
  mes: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
  nota: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
})
