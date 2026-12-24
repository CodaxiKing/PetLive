import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CrownSimple } from 'phosphor-react-native/src/icons/CrownSimple';
import { useAuth } from '../src/auth/AuthProvider';
import { BotaoPrimario } from '../src/components/BotaoPrimario';
import { Aviso, Linha, Lista, SecaoRotulo } from '../src/components/Design';
import { HeroiOnda } from '../src/components/HeroiOnda';
import { textoDeErro } from '../src/lib/erros';
import { registrarEvento } from '../src/lib/eventos';
import { useEstadoPlano } from '../src/lib/plano';
import { comprarNaLoja, economiaAnual, lojaDisponivel, NOME_LOJA, ofertasDaLoja, restaurarNaLoja, type OfertaLoja } from '../src/premium/loja';
import { conviteDe } from '../src/premium/convite';
import { useLimitesPlano } from '../src/premium/useLimitesPlano';
import { planosPremium, precoTexto, type PlanoPremium } from '../src/premium/oferta';
import { colors } from '../src/theme/colors';
import { fontFamily } from '../src/theme/typography';

/** Pets e documentos sem limite só entram na lista quando o plano grátis tem limite de verdade. */
const RECURSOS_COM_LIMITE = ['Todos os seus pets na mesma conta', 'Exames, receitas e laudos sem limite'];
const RECURSOS = [
  'Cuidados divididos com a família: até 4 pessoas por pet',
  'Dossiê do veterinário: 12 meses de saúde e os exames em um só PDF',
  'Resumo do mês com comparação, gastos e o que vence',
  '10 leituras do cartão de vacina por foto, todo mês',
  'Fotos sem limite na linha do tempo',
  'Histórico completo de passeios e despesas, com CSV e PDF',
  'Carteirinha e checklist de viagem em PDF',
  'Comparar fotos de marcas no corpo ao longo do tempo',
  'Todas as bordas de foto e temas do cartão do pet',
];

/**
 * Premium (versão 2 do protótipo): plano atual, o que vem no Premium e a
 * assinatura pela loja de apps, mensal ou anual, com o teste grátis da loja. A compra é só pela
 * Google Play ou App Store; cancelar também é lá, a qualquer momento.
 */
export default function Premium() {
  const { user } = useAuth();
  const plano = useEstadoPlano();
  const limites = useLimitesPlano()?.dados;
  const recursos = limites?.ativos ? [...RECURSOS_COM_LIMITE, ...RECURSOS] : RECURSOS;
  const insets = useSafeAreaInsets();
  const premium = plano.plano === 'premium';
  // De onde o tutor veio: o recurso bloqueado abre a tela e vai nos eventos do funil.
  const convite = conviteDe(useLocalSearchParams<{ origem?: string }>().origem);
  const origem = convite?.origem ?? 'perfil';
  const visto = useRef(false);
  const [painel, setPainel] = useState<PlanoPremium | null>(null);
  // null enquanto a loja não respondeu; lista vazia quando ela não tem plano à venda.
  const [ofertas, setOfertas] = useState<OfertaLoja[] | null>(null);
  const [ciclo, setCiclo] = useState<OfertaLoja['ciclo'] | null>(null);
  const [comprando, setComprando] = useState(false);
  const [restaurando, setRestaurando] = useState(false);
  const disponivel = lojaDisponivel();

  // Conta a visita uma vez, só de quem ainda não assina.
  const naoAssinante = !plano.carregando && !plano.erro && !premium;
  useEffect(() => {
    if (!naoAssinante || visto.current) return;
    visto.current = true;
    registrarEvento('paywall_visto', { origem });
  }, [naoAssinante, origem]);

  useFocusEffect(
    useCallback(() => {
      planosPremium().then((l) => setPainel(l.find((p) => p.ciclo === 'mensal') ?? null), () => setPainel(null));
      if (user && lojaDisponivel()) ofertasDaLoja(user.id).then(setOfertas, () => setOfertas(null));
    }, [user]),
  );

  // Sem escolha do tutor vale o mensal, o plano do preço anunciado.
  const loja = ofertas?.find((o) => o.ciclo === ciclo) ?? ofertas?.[0] ?? null;
  const anual = loja?.ciclo === 'anual';
  const periodo = anual ? 'ano' : 'mês';
  const economia = economiaAnual(ofertas ?? []);
  const preco = loja?.preco ?? (painel ? precoTexto(painel.preco_centavos) : null);
  const dias = painel?.dias_teste ?? 7;
  const temTeste = loja ? loja.temTeste : Boolean(painel?.dias_teste);

  // O webhook da loja libera o Premium no servidor em segundos: confere de novo depois.
  function aguardarServidor() {
    plano.recarregar();
    setTimeout(plano.recarregar, 4000);
  }

  async function assinar() {
    if (!user || !loja) return;
    setComprando(true);
    registrarEvento('premium_compra_iniciada', { origem, teste: temTeste, ciclo: loja.ciclo });
    try {
      const r = await comprarNaLoja(user.id, loja);
      if (r === 'cancelado') return;
      registrarEvento('premium_compra_concluida', { origem, teste: temTeste, ciclo: loja.ciclo, confirmada: r === 'premium' });
      aguardarServidor();
      Alert.alert(
        r === 'premium' ? 'Premium liberado' : 'Compra em análise',
        r === 'premium'
          ? temTeste ? `Seus ${dias} dias grátis começaram. Cancele quando quiser na ${NOME_LOJA}.` : 'Obrigado por assinar o PetLive Premium.'
          : `A ${NOME_LOJA} ainda está confirmando o pagamento. O Premium libera sozinho assim que ela aprovar.`,
      );
    } catch (e) {
      Alert.alert('Não deu para assinar', textoDeErro(e));
    } finally {
      setComprando(false);
    }
  }

  async function restaurar() {
    if (!user) return;
    setRestaurando(true);
    try {
      const ok = await restaurarNaLoja(user.id);
      if (ok) aguardarServidor();
      Alert.alert(ok ? 'Assinatura restaurada' : 'Nenhuma assinatura encontrada', ok ? 'O Premium volta a valer nesta conta.' : `Não achamos assinatura ativa na sua conta da ${NOME_LOJA}.`);
    } catch (e) {
      Alert.alert('Não deu para restaurar', textoDeErro(e));
    } finally {
      setRestaurando(false);
    }
  }

  return <View style={s.tela}>
    <HeroiOnda icone="coroa" tema="roxo" titulo="Premium" subtitulo="PetLive" />
    <ScrollView style={s.tela} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: insets.bottom + 24, gap: 14 }}>
    {convite && naoAssinante ? <Aviso titulo={convite.titulo} sub={convite.texto} tom="roxo" /> : null}
    <View style={s.cartaoEscuro}>
      <View style={s.coroa}><CrownSimple size={22} color={colors.premiumText} weight="fill" /></View>
      {plano.carregando ? <ActivityIndicator color={colors.premiumText} accessibilityLabel="Consultando seu plano" /> : plano.erro ? <>
        <Text accessibilityRole="alert" style={s.textoClaro}>Não foi possível consultar seu plano. Confira sua conexão e tente novamente.</Text>
        <Pressable accessibilityRole="button" onPress={plano.recarregar}><Text style={s.linkClaro}>Consultar novamente</Text></Pressable>
      </> : premium ? <>
        <Text style={s.planoTitulo}>Seu plano é Premium</Text>
        <Text style={s.textoClaro}>Os recursos Premium estão liberados. O período e a renovação ficam em Minha assinatura.</Text>
      </> : <>
        {preco ? <Text style={s.preco}>{preco}<Text style={s.precoMes}>/{periodo}</Text></Text> : <Text style={s.planoTitulo}>Premium</Text>}
        <Text style={s.textoClaro}>
          {temTeste ? `${dias} dias grátis para testar. Cancele quando quiser.` : 'Cancele quando quiser.'}
        </Text>
      </>}
    </View>

    <SecaoRotulo texto="O que vem no Premium" />
    <Lista>
      {recursos.map((r) => <Linha key={r} titulo={r} icone="check" tom="ok" />)}
    </Lista>
    <View style={s.cartao}>
      <Text style={s.subtitulo}>Continua grátis, sempre</Text>
      <Text style={s.texto}>Vacinas, remédios, lembretes, SOS com triagem de urgência, primeiros socorros, “Posso dar isso?”, mapa, lojas e o QR da coleira com aviso de leitura. Também a Academy, as jornadas, a dieta do veterinário, o diário de saúde e de comportamento, atividades e condição corporal. O que protege o pet nunca fica atrás de assinatura.</Text>
    </View>

    {!premium && !plano.carregando ? (disponivel && loja ? <>
      {ofertas && ofertas.length > 1 ? (
        <View accessibilityRole="radiogroup" style={s.planos}>
          {ofertas.map((o) => {
            const escolhido = o.ciclo === loja.ciclo;
            return (
              <Pressable key={o.ciclo} accessibilityRole="radio" accessibilityState={{ checked: escolhido, disabled: comprando }} disabled={comprando} onPress={() => setCiclo(o.ciclo)} style={[s.plano, escolhido && s.planoEscolhido]}>
                <View style={s.planoTopo}>
                  <Text style={s.planoNome}>{o.ciclo === 'anual' ? 'Anual' : 'Mensal'}</Text>
                  {o.ciclo === 'anual' && economia > 0 ? <Text style={s.economia}>Economize {economia}%</Text> : null}
                </View>
                <Text style={s.planoPreco}>{o.preco}/{o.ciclo === 'anual' ? 'ano' : 'mês'}</Text>
                {o.porMes ? <Text style={s.planoSub}>Equivale a {o.porMes} por mês</Text> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <BotaoPrimario titulo={temTeste ? `Começar ${dias} dias grátis` : `Assinar por ${loja.preco}/${periodo}`} carregando={comprando} onPress={assinar} />
      <Text style={s.nota}>
        {temTeste
          ? `Depois do teste, ${loja.preco} por ${periodo} na sua conta da ${NOME_LOJA}. Cancele a qualquer momento nas assinaturas da ${NOME_LOJA}, sem custo no teste.`
          : `Cobrado na sua conta da ${NOME_LOJA} todo ${periodo}. Cancele a qualquer momento nas assinaturas da ${NOME_LOJA}.`}
      </Text>
    </> : disponivel && ofertas === null ? (
      <ActivityIndicator color={colors.primaryDeep} accessibilityLabel="Consultando a loja" />
    ) : (
      <Aviso titulo="Assinatura pela loja" sub={`A assinatura é feita pela ${NOME_LOJA} e chega com a próxima versão do app. Atualize o PetLive na loja para assinar.`} tom="atencao" />
    )) : null}
    {disponivel ? (
      <Pressable accessibilityRole="button" onPress={restaurar} disabled={restaurando} style={s.restaurar} hitSlop={8}>
        <Text style={s.restaurarTexto}>{restaurando ? 'Restaurando…' : 'Já assinei: restaurar compra'}</Text>
      </Pressable>
    ) : null}
    {/* Quem não assina chega em Minha assinatura pelo Perfil; aqui o botão só competia com o de assinar. */}
    {premium ? <BotaoPrimario titulo="Minha assinatura" claro onPress={() => router.push('/premium/assinatura')} /> : null}
    </ScrollView>
  </View>;
}
const s = StyleSheet.create({
  // Versão 2: voltar e título na mesma linha.
  tela: { flex: 1, backgroundColor: colors.background },
  cartaoEscuro: { padding: 20, backgroundColor: colors.premiumSurface, borderRadius: 24, gap: 6 },
  coroa: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  planoTitulo: { fontFamily: fontFamily.extraBold, color: colors.black, fontSize: 24, letterSpacing: -0.4 },
  preco: { fontFamily: fontFamily.extraBold, color: colors.black, fontSize: 36, letterSpacing: -1.2 },
  precoMes: { fontFamily: fontFamily.semiBold, fontSize: 16, letterSpacing: 0, color: colors.premiumText },
  textoClaro: { fontFamily: fontFamily.regular, color: colors.premiumText, fontSize: 15, lineHeight: 22 },
  linkClaro: { fontFamily: fontFamily.bold, color: colors.black, fontSize: 15, paddingVertical: 12 },
  cartao: { padding: 18, backgroundColor: colors.successSurface, borderRadius: 24, gap: 8 },
  subtitulo: { fontFamily: fontFamily.bold, color: colors.black, fontSize: 16 },
  texto: { fontFamily: fontFamily.regular, color: colors.successText, fontSize: 14, lineHeight: 21 },
  planos: { flexDirection: 'row', gap: 10 },
  plano: { flex: 1, padding: 14, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border, gap: 2 },
  planoEscolhido: { borderColor: colors.black },
  planoTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  planoNome: { fontFamily: fontFamily.bold, color: colors.black, fontSize: 15 },
  economia: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.successText, backgroundColor: colors.successSurface, borderRadius: 999, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 2 },
  planoPreco: { fontFamily: fontFamily.bold, color: colors.text, fontSize: 14 },
  planoSub: { fontFamily: fontFamily.regular, color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  nota: { fontFamily: fontFamily.regular, color: colors.textMuted, fontSize: 13, lineHeight: 18, marginHorizontal: 4, textAlign: 'center' },
  restaurar: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  restaurarTexto: { fontFamily: fontFamily.bold, color: colors.primaryDeep, fontSize: 14, textDecorationLine: 'underline' },
});
