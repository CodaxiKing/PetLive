import { type ReactNode, useCallback, useState } from 'react'
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Tocavel } from '../../src/components/Animacoes'
import { Icone } from '../../src/components/Icone'
import { textoDeErro } from '../../src/lib/erros'
import {
  categoriaDaLoja,
  localDaLoja,
  lojasPorPerto,
  paramsMapaDaLoja,
  RAIO_LOJAS_PADRAO_KM,
  RAIOS_LOJAS_KM,
  ROTULO_TIPO_LOJA,
  textoAPartirDe,
  TIPOS_LOJA,
  type LojaPerto,
  type TipoLoja,
} from '../../src/loja/lojasAba'
import { FolhaRota } from '../../src/mapa/FolhaRota'
import { IlustracaoLugar } from '../../src/mapa/IlustracaoLugar'
import { formatarDistancia } from '../../src/mapa/lugares'
import { useLocalizacao } from '../../src/mapa/useLocalizacao'
import { colors } from '../../src/theme/colors'
import { radius, shadow } from '../../src/theme/tokens'
import { fontFamily, typography } from '../../src/theme/typography'

/**
 * Aba Lojas: vitrine dos estabelecimentos cadastrados no PetLive (clínicas,
 * petshops, banho e tosa, creches, hotelzinhos, passeadores) que estão no
 * raio escolhido e têm serviços com preço. Cada cartão abre a página da loja
 * e tem atalhos para vê-la no mapa do app e traçar a rota (Waze, Maps...).
 */
export default function Lojas() {
  const insets = useSafeAreaInsets()
  const { permissao, posicao, localizar, localizando } = useLocalizacao()
  const [tipo, setTipo] = useState<TipoLoja | null>(null)
  const [raioKm, setRaioKm] = useState<number>(RAIO_LOJAS_PADRAO_KM)
  const [lojas, setLojas] = useState<LojaPerto[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [atualizando, setAtualizando] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const [rota, setRota] = useState<LojaPerto | null>(null)

  // Recarrega ao voltar para a aba: lojas abrem e fecham ao longo do dia.
  useFocusEffect(
    useCallback(() => {
      if (!posicao) return
      let vivo = true
      setErro(null)
      lojasPorPerto(posicao, raioKm, tipo)
        .then((lista) => vivo && setLojas(lista))
        .catch((e: unknown) => vivo && setErro(textoDeErro(e, 'Não foi possível carregar as lojas agora.')))
        .finally(() => vivo && setAtualizando(false))
      return () => {
        vivo = false
      }
    // O contador força nova consulta ao puxar para atualizar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [posicao, raioKm, tipo, tentativa]),
  )

  function escolherTipo(valor: TipoLoja | null) {
    if (valor === tipo) return
    setLojas(null)
    setTipo(valor)
  }

  function escolherRaio(valor: number) {
    if (valor === raioKm) return
    setLojas(null)
    setRaioKm(valor)
  }

  function recarregar() {
    setAtualizando(true)
    setTentativa((n) => n + 1)
  }

  const rodape = Math.max(insets.bottom, 20) + 68 + 24

  const topo = (
    <View>
      <Text style={estilos.titulo}>Lojas</Text>
      <Text style={estilos.subtitulo}>
        Estabelecimentos cadastrados no PetLive perto de você, com serviços e preços.
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.chips}>
        <Chip rotulo="Todas" ativo={tipo === null} onPress={() => escolherTipo(null)} />
        {TIPOS_LOJA.map((t) => (
          <Chip key={t.valor} rotulo={t.rotulo} ativo={tipo === t.valor} onPress={() => escolherTipo(t.valor)} />
        ))}
      </ScrollView>

      <View style={estilos.linhaRaio}>
        <Text style={estilos.rotuloRaio}>Raio</Text>
        {RAIOS_LOJAS_KM.map((r) => (
          <Pressable
            key={r}
            onPress={() => escolherRaio(r)}
            accessibilityRole="button"
            accessibilityState={{ selected: r === raioKm }}
            accessibilityLabel={`Raio de ${r} quilômetros`}
            style={[estilos.raio, r === raioKm && estilos.raioAtivo]}
          >
            <Text style={[estilos.raioTexto, r === raioKm && estilos.raioTextoAtivo]}>{r} km</Text>
          </Pressable>
        ))}
      </View>
    </View>
  )

  let corpo: ReactNode = null
  if (!posicao && !localizando) {
    corpo = (
      <Aviso
        titulo={permissao === 'negada' ? 'Precisamos da sua localização' : 'Não achamos sua localização'}
        texto="A aba Lojas mostra só os estabelecimentos dentro do raio em volta de você."
        acao="Usar minha localização"
        onAcao={localizar}
      />
    )
  } else if (erro) {
    corpo = <Aviso titulo="Algo deu errado" texto={erro} acao="Tentar de novo" onAcao={recarregar} />
  } else if (!posicao || lojas === null) {
    corpo = <ActivityIndicator color={colors.primaryDeep} style={{ marginTop: 40 }} />
  } else if (lojas.length === 0) {
    const maior = RAIOS_LOJAS_KM.find((r) => r > raioKm)
    corpo = (
      <Aviso
        titulo="Nenhuma loja por aqui ainda"
        texto={`Não há ${tipo ? ROTULO_TIPO_LOJA[tipo].toLowerCase() : 'loja'} cadastrada com serviços em até ${raioKm} km.`}
        acao={maior ? `Ampliar para ${maior} km` : undefined}
        onAcao={maior ? () => escolherRaio(maior) : undefined}
      />
    )
  }

  return (
    <View style={[estilos.tela, { paddingTop: insets.top + 12 }]}>
      <FlatList
        data={corpo ? [] : (lojas ?? [])}
        keyExtractor={(l) => l.id}
        ListHeaderComponent={topo}
        ListEmptyComponent={corpo ? <View>{corpo}</View> : undefined}
        contentContainerStyle={[estilos.lista, { paddingBottom: rodape }]}
        refreshControl={posicao ? <RefreshControl refreshing={atualizando} onRefresh={recarregar} /> : undefined}
        renderItem={({ item }) => (
          <CartaoLoja
            loja={item}
            onAbrir={() => router.push({ pathname: '/loja/[id]', params: { id: item.id } })}
            onMapa={() => router.navigate({ pathname: '/mapa', params: { ...paramsMapaDaLoja(item), ts: String(Date.now()) } })}
            onRota={() => setRota(item)}
          />
        )}
      />
      <FolhaRota
        destino={rota ? { lat: rota.lat, lng: rota.lng, nome: rota.name, distanciaKm: rota.distancia_km } : null}
        onFechar={() => setRota(null)}
      />
    </View>
  )
}

function Chip({ rotulo, ativo, onPress }: { rotulo: string; ativo: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      style={[estilos.chip, ativo && estilos.chipAtivo]}
    >
      <Text style={[estilos.chipTexto, ativo && estilos.chipTextoAtivo]}>{rotulo}</Text>
    </Pressable>
  )
}

function Aviso({ titulo, texto, acao, onAcao }: { titulo: string; texto: string; acao?: string; onAcao?: () => void }) {
  return (
    <View style={estilos.aviso}>
      <IlustracaoLugar categoria="petshop" tamanho={64} />
      <Text style={estilos.avisoTitulo}>{titulo}</Text>
      <Text style={estilos.avisoTexto}>{texto}</Text>
      {acao && onAcao ? (
        <Pressable onPress={onAcao} accessibilityRole="button" style={estilos.avisoBotao}>
          <Text style={estilos.avisoBotaoTexto}>{acao}</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

function CartaoLoja({ loja, onAbrir, onMapa, onRota }: { loja: LojaPerto; onAbrir: () => void; onMapa: () => void; onRota: () => void }) {
  const local = localDaLoja(loja)
  const nota = loja.rating_avg && loja.rating_count > 0 ? `${Number(loja.rating_avg).toFixed(1).replace('.', ',')} ★ (${loja.rating_count})` : 'Novo'
  return (
    <View style={estilos.cartao}>
      <Tocavel onPress={onAbrir} accessibilityRole="button" accessibilityLabel={`Abrir ${loja.name}`} escala={0.98}>
        <View style={estilos.cartaoTopo}>
          <View style={estilos.foto}>
            {loja.photo_url ? (
              <Image source={{ uri: loja.photo_url }} style={estilos.fotoImagem} accessibilityIgnoresInvertColors />
            ) : (
              <IlustracaoLugar categoria={categoriaDaLoja(loja.kind)} tamanho={46} />
            )}
          </View>
          <View style={estilos.cartaoTexto}>
            <Text style={estilos.nome} numberOfLines={1}>
              {loja.name}
            </Text>
            <Text style={estilos.linha} numberOfLines={1}>
              {[ROTULO_TIPO_LOJA[loja.kind] ?? ROTULO_TIPO_LOJA.outro, formatarDistancia(loja.distancia_km), nota].filter(Boolean).join(' · ')}
            </Text>
            {local ? (
              <Text style={estilos.linha} numberOfLines={1}>
                {local}
              </Text>
            ) : null}
          </View>
          <Icone nome="seta" size={18} espessura={2} />
        </View>

        <View style={estilos.selos}>
          <View style={[estilos.selo, { backgroundColor: loja.aberta ? colors.successSurface : colors.disabled }]}>
            <Text style={[estilos.seloTexto, { color: loja.aberta ? colors.successText : colors.textMuted }]}>
              {loja.aberta ? 'Aberta agora' : 'Fechada agora'}
            </Text>
          </View>
          {loja.emergencia_24h ? (
            <View style={[estilos.selo, { backgroundColor: colors.healthSurface }]}>
              <Text style={[estilos.seloTexto, { color: colors.healthText }]}>Emergência 24h</Text>
            </View>
          ) : null}
          <View style={[estilos.selo, { backgroundColor: colors.primarySurface }]}>
            <Text style={[estilos.seloTexto, { color: colors.primaryDark }]}>{textoAPartirDe(loja.a_partir_cents)}</Text>
          </View>
        </View>

        <Text style={estilos.servicos} numberOfLines={1}>
          {loja.servicos.join(' · ')}
          {loja.qtd_servicos > loja.servicos.length ? ` e mais ${loja.qtd_servicos - loja.servicos.length}` : ''}
        </Text>
      </Tocavel>

      <View style={estilos.acoes}>
        <Pressable onPress={onMapa} accessibilityRole="button" accessibilityLabel={`Ver ${loja.name} no mapa`} style={estilos.acao}>
          <Icone nome="local" size={18} espessura={2} />
          <Text style={estilos.acaoTexto}>Ver no mapa</Text>
        </Pressable>
        <Pressable onPress={onRota} accessibilityRole="button" accessibilityLabel={`Traçar rota até ${loja.name}`} style={[estilos.acao, estilos.acaoRota]}>
          <Icone nome="rota" size={18} espessura={2} />
          <Text style={estilos.acaoTexto}>Como chegar</Text>
        </Pressable>
      </View>
    </View>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  lista: { paddingHorizontal: 16, gap: 12 },
  titulo: { ...typography.h1, color: colors.text },
  subtitulo: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  chips: { gap: 8, paddingVertical: 14 },
  chip: {
    paddingHorizontal: 14,
    minHeight: 38,
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipAtivo: { backgroundColor: colors.black, borderColor: colors.black },
  chipTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.text },
  chipTextoAtivo: { color: colors.white },
  linhaRaio: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  rotuloRaio: { ...typography.captionMedium, color: colors.textMuted, marginRight: 2 },
  raio: { paddingHorizontal: 12, minHeight: 34, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.disabled },
  raioAtivo: { backgroundColor: colors.primary },
  raioTexto: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.textMuted },
  raioTextoAtivo: { color: colors.primaryDark },
  cartao: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 14, ...shadow.card },
  cartaoTopo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  foto: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fotoImagem: { width: '100%', height: '100%' },
  cartaoTexto: { flex: 1, minWidth: 0, gap: 2 },
  nome: { fontFamily: fontFamily.bold, fontSize: 17, color: colors.text },
  linha: { ...typography.caption, color: colors.textMuted },
  selos: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  selo: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  seloTexto: { fontFamily: fontFamily.semiBold, fontSize: 12 },
  servicos: { ...typography.caption, color: colors.text, marginTop: 8 },
  acoes: { flexDirection: 'row', gap: 8, marginTop: 12 },
  acao: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
  },
  acaoRota: { backgroundColor: colors.primary },
  acaoTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.text },
  aviso: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 24, gap: 8 },
  avisoTitulo: { ...typography.h3, color: colors.text, textAlign: 'center', marginTop: 8 },
  avisoTexto: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  avisoBotao: { marginTop: 8, paddingHorizontal: 20, minHeight: 44, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.black },
  avisoBotaoTexto: { fontFamily: fontFamily.semiBold, fontSize: 15, color: colors.white },
})
