import { Apoio, Aviso, BotaoLinha, Etiqueta, Linha, Lista, SecaoRotulo, TextoFim } from '../../src/components/Design'
import { Campo } from '../../src/components/Campo'
import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { BotaoPrimario } from '../../src/components/BotaoPrimario'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { reais } from '../../src/despesas/despesas'
import { useCarrinho } from '../../src/loja/loja'
import { aplicarCupom, cuponsParaMim, escolherCupom, textoCupom, useCupom, type Cupom } from '../../src/pagamentos/pagamentos'
import { colors } from '../../src/theme/colors'
import { fontFamily } from '../../src/theme/typography'
import { textoDeErro } from '../../src/lib/erros'

const ate = (iso: string | null) => (iso ? ` · até ${new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}` : '')

/** Cupom de desconto (protótipo Cupom): digitar o código ou usar um dos cupons do tutor. */
export default function TelaCupom() {
  const { subtotal: subtotalParam } = useLocalSearchParams<{ subtotal: string }>()
  const subtotal = Number(subtotalParam) || 0
  const { lojaId } = useCarrinho()
  const aplicado = useCupom(lojaId)
  const [codigo, setCodigo] = useState(aplicado?.code ?? '')
  const [disponiveis, setDisponiveis] = useState<Cupom[]>([])
  const [aplicando, setAplicando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (lojaId) cuponsParaMim(lojaId).then(setDisponiveis, () => undefined)
  }, [lojaId])

  async function aplicar(valor = codigo) {
    if (!lojaId || !valor.trim()) return
    setAplicando(true)
    setErro(null)
    try {
      const c = await aplicarCupom(lojaId, valor, subtotal)
      escolherCupom(lojaId, c)
      setCodigo(c.code)
    } catch (e) {
      setErro(textoDeErro(e))
    } finally {
      setAplicando(false)
    }
  }

  const desconto = aplicado ? Math.min(aplicado.desconto_cents, subtotal) : 0

  return (
    <View style={s.tela}>
      <HeroiOnda icone="cupom" titulo="Cupom de desconto" />
      <ScrollView contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Campo
          rotulo="Código do cupom"
          placeholder="Digite o código"
          value={codigo}
          onChangeText={(t) => {
            setCodigo(t.toUpperCase().replace(/[^A-Z0-9]/g, ''))
            setErro(null)
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={20}
          returnKeyType="done"
          onSubmitEditing={() => aplicar()}
          direita={<BotaoLinha texto={aplicando ? 'Conferindo' : 'Aplicar'} desabilitado={!codigo || aplicando} onPress={() => aplicar()} />}
        />
        {erro ? <Text style={s.erro} accessibilityRole="alert">{erro}</Text> : null}

        {aplicado ? (
          <Aviso tom="ok" titulo={`Cupom aplicado: ${aplicado.code}`} sub={textoCupom(aplicado)} acao="Tirar" onAcao={() => lojaId && escolherCupom(lojaId, null)} />
        ) : null}

        {disponiveis.length ? (
          <>
            <SecaoRotulo texto="Cupons para você" />
            <Lista>
              {disponiveis.map((c) => (
                <Linha
                  key={c.code}
                  icone="cupom"
                  titulo={c.code}
                  sub={`${textoCupom(c)}${ate(c.valido_ate) ?? ''}`}
                  direita={aplicado?.code === c.code ? <Etiqueta texto="Usando" tom="ok" /> : <BotaoLinha texto="Usar" rotuloAcessivel={`Usar ${c.code}`} onPress={() => aplicar(c.code)} />}
                />
              ))}
            </Lista>
          </>
        ) : null}

        <Lista>
          <Linha titulo="Subtotal" direita={<TextoFim texto={reais(subtotal)} />} />
          {aplicado ? <Linha titulo={`Desconto ${aplicado.code}`} direita={<TextoFim texto={`− ${reais(desconto)}`} />} /> : null}
          <Linha titulo="Total" direita={<TextoFim texto={reais(subtotal - desconto)} />} />
        </Lista>
        <Apoio texto="A entrega, quando houver, não entra no desconto." />
      </ScrollView>
      <View style={s.rodape}>
        <BotaoPrimario titulo="Voltar à solicitação" onPress={() => router.back()} />
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 14 },
  erro: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.danger, paddingHorizontal: 4 },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
})
