import { useCallback, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect } from 'expo-router'
import { HeroiOnda } from '../../src/components/HeroiOnda'
import { Etiqueta, Linha, Lista, SecaoRotulo } from '../../src/components/Design'
import { reais } from '../../src/despesas/despesas'
import { mensagemDeErro } from '../../src/lib/cacheOffline'
import { minhasSolicitacoes, STATUS_FINAIS, TEXTO_STATUS, type Solicitacao } from '../../src/loja/loja'
import { haQuanto } from '../../src/perdido/perdido'
import { colors } from '../../src/theme/colors'
import { fontFamily } from '../../src/theme/typography'
import { textoDeErro } from '../../src/lib/erros'

/** Minhas solicitações às lojas, das mais recentes. */
export default function Pedidos() {
  const [lista, setLista] = useState<Solicitacao[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useFocusEffect(
    useCallback(() => {
      minhasSolicitacoes().then(setLista, (e: unknown) => setErro(mensagemDeErro(textoDeErro(e))))
    }, []),
  )

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="sacola" subtitulo="Lojas" titulo="Minhas solicitações" />
      {!lista ? (
        <View style={estilos.centro}>{erro ? <Text style={estilos.vazio}>{erro}</Text> : <ActivityIndicator color={colors.primaryDeep} />}</View>
      ) : lista.length === 0 ? (
        <Text style={estilos.vazio}>Você ainda não fez solicitações. Encontre lojas no mapa.</Text>
      ) : (
        <ScrollView contentContainerStyle={estilos.lista} showsVerticalScrollIndicator={false}>
          {([
            ['Em andamento', lista.filter((s) => !STATUS_FINAIS.includes(s.status))],
            ['Concluídos', lista.filter((s) => STATUS_FINAIS.includes(s.status))],
          ] as const).map(([rotulo, itens]) =>
            itens.length ? (
              <View key={rotulo} style={estilos.grupo}>
                <SecaoRotulo texto={rotulo} />
                <Lista>
                  {itens.map((item) => (
                    <Linha
                      key={item.id}
                      titulo={item.loja.name}
                      sub={`${item.itens.map((i) => `${i.nome} × ${i.qty}`).join(', ')} · ${reais(item.total_cents)} · ${haQuanto(item.criado_em)}`}
                      icone="sacola"
                      tom={STATUS_FINAIS.includes(item.status) ? 'neutro' : 'azul'}
                      rotuloAcessivel={`${item.loja.name}, ${TEXTO_STATUS[item.status]}`}
                      direita={<Etiqueta texto={TEXTO_STATUS[item.status]} tom={STATUS_FINAIS.includes(item.status) ? 'neutro' : 'azul'} />}
                      onPress={() => router.push(`/pedidos/${item.id}`)}
                    />
                  ))}
                </Lista>
              </View>
            ) : null,
          )}
        </ScrollView>
      )}
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  lista: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 18 },
  grupo: { gap: 10 },
  vazio: { fontFamily: fontFamily.regular, fontSize: 14, color: colors.textMuted, textAlign: 'center', padding: 24 },
})
