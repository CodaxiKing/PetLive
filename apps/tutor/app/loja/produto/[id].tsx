import { Aviso, Destaque, Linha, Lista, SecaoRotulo } from '../../../src/components/Design'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { Tocavel } from '../../../src/components/Animacoes'
import { BotaoPrimario } from '../../../src/components/BotaoPrimario'
import { Icone } from '../../../src/components/Icone'
import { reais } from '../../../src/despesas/despesas'
import { mensagemDeErro } from '../../../src/lib/cacheOffline'
import { abrirProduto, adicionarAoCarrinho, denunciarItem, esvaziarCarrinho, MOTIVOS_DENUNCIA_LOJA, type Loja, type Produto } from '../../../src/loja/loja'
import { tracarRota } from '../../../src/mapa/acoes'
import { colors } from '../../../src/theme/colors'
import { fontFamily } from '../../../src/theme/typography'
import { textoDeErro } from '../../../src/lib/erros'

/**
 * Produto (protótipos Produto e ProdutoReceita). Produto "só no local, com
 * receita" mostra preço e o aviso da loja, sem poder solicitar pelo app.
 */
export default function ProdutoLoja() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [dados, setDados] = useState<{ produto: Produto; loja: Loja } | null | 'indisponivel'>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [qtd, setQtd] = useState(1)

  useFocusEffect(
    useCallback(() => {
      if (!id) return
      abrirProduto(id).then(
        (r) => setDados(r.disponivel ? { produto: r.produto, loja: r.loja } : 'indisponivel'),
        (e: unknown) => setErro(mensagemDeErro(textoDeErro(e))),
      )
    }, [id]),
  )

  if (!dados || dados === 'indisponivel') {
    return (
      <View style={[estilos.tela, estilos.centro]}>
        {dados === 'indisponivel' ? <Text style={estilos.texto}>Este produto não está mais na vitrine.</Text> : erro ? <Text style={estilos.texto}>{erro}</Text> : <ActivityIndicator color={colors.primaryDeep} />}
      </View>
    )
  }

  const { produto, loja } = dados
  const receita = produto.venda === 'local_com_receita'
  const maximo = Math.min(99, produto.stock ?? 99)

  function adicionar() {
    const item = { id: produto.id, name: produto.name, price_cents: produto.price_cents, photo_url: produto.photo_url }
    if (adicionarAoCarrinho(loja.id, item, qtd) === 'outra_loja') {
      Alert.alert('Começar outra solicitação?', 'Sua solicitação tem itens de outra loja. Cada solicitação é de uma loja só.', [
        { text: 'Manter a atual', style: 'cancel' },
        { text: 'Começar nova', style: 'destructive', onPress: () => { esvaziarCarrinho(); adicionarAoCarrinho(loja.id, item, qtd); router.back() } },
      ])
      return
    }
    router.back()
  }

  return (
    <View style={estilos.tela}>
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <HeroiOnda icone="sacola" subtitulo={loja.name} titulo={produto.name} />
        <View style={estilos.corpo}>
          <View style={estilos.fotoCaixa}>
            {produto.photo_url ? <Image source={{ uri: produto.photo_url }} style={estilos.foto} accessibilityLabel={produto.name} /> : <Icone nome="sacola" size={56} cor={colors.primaryDeep} />}
          </View>
          <Destaque
            rotulo="Preço na loja"
            valor={produto.price_cents === null ? 'Consulte a loja' : reais(produto.price_cents)}
            etiqueta={
              receita
                ? { texto: 'Só na loja', tom: 'saude' }
                : produto.disponivel
                  ? { texto: produto.stock !== null ? `${produto.stock} em estoque` : 'Disponível', tom: 'ok' }
                  : { texto: 'Esgotado', tom: 'neutro' }
            }
          />
          {receita ? (
            <Aviso
              tom="saude"
              titulo="Exige receita veterinária"
              sub={produto.receita_msg ?? 'Venda mediante receita veterinária. A compra é feita só na loja; aqui você vê preço e disponibilidade.'}
            />
          ) : null}
          {produto.mensagem_tutor ? <Aviso tom="azul" titulo={produto.mensagem_tutor} /> : null}
          <Lista>
            <Linha icone="loja" titulo={loja.name} sub={loja.aberta ? 'Aberta agora' : 'Fechada agora'} onPress={() => router.push(`/loja/${loja.id}`)} />
            {loja.pickup_enabled ? <Linha icone="sacola" tom="ok" titulo="Retirada na loja" sub={loja.address} /> : null}
            {loja.delivery_enabled ? <Linha icone="carro" tom="ok" titulo="Entrega" sub={loja.delivery_fee_cents ? `A partir de ${reais(loja.delivery_fee_cents)}` : 'Grátis'} /> : null}
          </Lista>
          {produto.description ? (
            <>
              <SecaoRotulo texto="Sobre o produto" />
              <Text style={estilos.texto}>{produto.description}</Text>
            </>
          ) : null}
          <Tocavel
            accessibilityRole="button"
            onPress={() =>
              Alert.alert('Denunciar este anúncio', 'A equipe do PetLive revisa.', [
                ...MOTIVOS_DENUNCIA_LOJA.map((m) => ({
                  text: m,
                  onPress: () => denunciarItem('produto', produto.id, m).then(() => Alert.alert('Obrigado', 'Recebemos a denúncia.'), (e: Error) => Alert.alert('Não deu certo', textoDeErro(e))),
                })),
                { text: 'Cancelar', style: 'cancel' as const },
              ])
            }
            style={estilos.denunciar}
          >
            <Text style={estilos.denunciarTexto}>Denunciar este anúncio</Text>
          </Tocavel>
        </View>
      </ScrollView>

      <View style={estilos.rodape}>
        {receita ? (
          <>
            <Text style={estilos.nota}>Não é possível solicitar nem pagar este produto pelo app.</Text>
            {loja.lat !== null && loja.lng !== null ? (
              <BotaoPrimario titulo="Como chegar" onPress={() => tracarRota({ lat: loja.lat as number, lng: loja.lng as number, nome: loja.name }).catch(() => undefined)} />
            ) : null}
          </>
        ) : produto.disponivel ? (
          <View style={estilos.compra}>
            <View style={estilos.contador}>
              <Tocavel accessibilityRole="button" accessibilityLabel="Menos um" disabled={qtd <= 1} onPress={() => setQtd((q) => Math.max(1, q - 1))} style={estilos.botaoQtd}>
                <Text style={estilos.qtdTexto}>−</Text>
              </Tocavel>
              <Text style={estilos.qtd} accessibilityLabel={`${qtd} unidades`}>{qtd}</Text>
              <Tocavel accessibilityRole="button" accessibilityLabel="Mais um" disabled={qtd >= maximo} onPress={() => setQtd((q) => Math.min(maximo, q + 1))} style={estilos.botaoQtd}>
                <Text style={estilos.qtdTexto}>+</Text>
              </Tocavel>
            </View>
            <View style={estilos.flex}>
              <BotaoPrimario titulo="Solicitar produto" desabilitado={!loja.aberta} onPress={adicionar} />
            </View>
          </View>
        ) : (
          <Text style={estilos.nota}>Produto esgotado no momento.</Text>
        )}
        {!receita && produto.disponivel && !loja.aberta ? <Text style={estilos.nota}>A loja está fechada agora. Volte no horário de atendimento.</Text> : null}
      </View>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  centro: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingBottom: 24 },
  fotoCaixa: { height: 220, borderRadius: 24, backgroundColor: colors.primarySurface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  foto: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  corpo: { paddingHorizontal: 20, paddingTop: 6, gap: 14 },
  texto: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 22, color: colors.textMuted },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, gap: 8 },
  nota: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  compra: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  contador: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 28, height: 56, paddingHorizontal: 6 },
  botaoQtd: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  qtdTexto: { fontFamily: fontFamily.bold, fontSize: 22, color: colors.black },
  qtd: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black, minWidth: 24, textAlign: 'center' },
  denunciar: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  denunciarTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.danger },
})
