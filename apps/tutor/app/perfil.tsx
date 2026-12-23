import { useCallback, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { CrownSimple } from 'phosphor-react-native/src/icons/CrownSimple';
import { useAuth } from '../src/auth/AuthProvider';
import { sairDoGoogle } from '../src/auth/google';
import { abrirAvaliacaoNaLoja, podeAvaliarNaLoja } from '../src/avaliacao/avaliacao';
import { Surgir, Tocavel } from '../src/components/Animacoes';
import { HeroiOnda } from '../src/components/HeroiOnda';
import { Icone, type NomeIcone } from '../src/components/Icone';
import { Linha, Lista, SecaoRotulo } from '../src/components/Design';
import { limparCacheOffline } from '../src/lib/cacheOffline';
import { enviarPendentes } from '../src/offline/enviar';
import { descartarTudo, itensDaFila } from '../src/offline/fila';
import { mascaraTelefone } from '../src/lib/mascaras';
import { useRecurso } from '../src/lib/configApp';
import { useEstadoPlano } from '../src/lib/plano';
import { supabase } from '../src/lib/supabase';
import { minhasSolicitacoes } from '../src/loja/loja';
import { meusEventos } from '../src/mapa/eventos';
import { carregarParceiros } from '../src/parceiros/parceiros';
import { pushDisponivel, registroPush } from '../src/notificacoes/push';
import { useCidade } from '../src/mapa/useCidade';
import { usePets } from '../src/pets/PetsProvider';
import { urlFotoPerfil } from '../src/perfil/foto';
import { colors } from '../src/theme/colors';
import { fontFamily } from '../src/theme/typography';
import { textoDeErro } from '../src/lib/erros';

/**
 * Perfil do tutor (versão 2 do protótipo, Perfil): avatar, nome e cidade com
 * o lápis de editar; quantos pets e o plano numa linha; o cartão do Premium; a
 * lista Conta e "Sair da conta". Os pets ficam na aba Pets.
 */
export default function Perfil() {
  // Comunidade só abre depois do gate de retenção (BUSINESS.md 5.28): a equipe liga em Sistema.
  const comunidade = useRecurso('comunidade', false);
  const router = useRouter();
  const { user } = useAuth();
  const plano = useEstadoPlano();
  const { pets } = usePets();

  const [nome, setNome] = useState<string | null>(null);
  const [saindo, setSaindo] = useState(false);
  const [telefone, setTelefone] = useState<string | null>(null);
  const [cidadePerfil, setCidadePerfil] = useState<string | null>(null);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  // Linhas que só aparecem quando há algo nelas: pedidos e eventos do tutor, parceiros disponíveis.
  const [tem, setTem] = useState({ pedidos: false, eventos: false, parceiros: false });
  const cidade = useCidade();

  // Recarrega ao voltar de Meus dados.
  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      // Falha de rede mantém o que já estava à vista.
      minhasSolicitacoes().then((l) => setTem((t) => ({ ...t, pedidos: l.length > 0 })), () => undefined);
      meusEventos().then((l) => setTem((t) => ({ ...t, eventos: l.length > 0 })), () => undefined);
      carregarParceiros().then((l) => setTem((t) => ({ ...t, parceiros: l.length > 0 })), () => undefined);
      supabase
        .from('profiles')
        .select('nome, telefone, cidade, avatar_url')
        .eq('id', user.id)
        .maybeSingle()
        .then(({ data }) => {
          setNome(data?.nome ?? null);
          setTelefone(data?.telefone ?? null);
          setCidadePerfil(data?.cidade ?? null);
          urlFotoPerfil(data?.avatar_url).then(setFotoUrl);
        });
    }, [user]),
  );

  const nomeExibido =
    nome?.trim() ||
    (typeof user?.user_metadata?.nome === 'string' && user.user_metadata.nome.trim()) ||
    (typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
    user?.email ||
    'Tutor PetLive';
  const inicial = nomeExibido.trim().charAt(0).toUpperCase();

  /** Registros feitos sem internet somem ao sair: tenta enviar antes e, se sobrar, pergunta. */
  async function podeSair(): Promise<boolean> {
    if (!(await itensDaFila()).length) return true;
    await enviarPendentes().catch(() => undefined);
    const faltam = (await itensDaFila()).length;
    if (!faltam) return true;
    return new Promise((resolver) =>
      Alert.alert(
        'Há registros sem enviar',
        `${faltam === 1 ? '1 registro feito' : `${faltam} registros feitos`} sem internet ainda não ${faltam === 1 ? 'foi enviado' : 'foram enviados'}. Se você sair agora, ${faltam === 1 ? 'ele será perdido' : 'eles serão perdidos'}.`,
        [
          { text: 'Ficar', style: 'cancel', onPress: () => resolver(false) },
          { text: 'Sair e perder', style: 'destructive', onPress: () => resolver(true) },
        ],
        { onDismiss: () => resolver(false) },
      ),
    );
  }

  async function sair() {
    if (saindo || !user) return;
    setSaindo(true);
    if (!(await podeSair().catch(() => true))) {
      setSaindo(false);
      return;
    }
    try {
      if (pushDisponivel()) await registroPush.prepararSaida(user.id);
      // Dados de saúde guardados para uso sem internet saem junto com a conta.
      await limparCacheOffline();
      const { error } = await supabase.auth.signOut();
      if (error) {
        registroPush.retomar();
        Alert.alert('Não foi possível sair', textoDeErro(error));
        return;
      }
      await descartarTudo(user.id);
      await sairDoGoogle();
      // Sem sessão o layout raiz volta para as boas-vindas.
      router.replace('/welcome');
    } catch {
      registroPush.retomar();
      Alert.alert('Não foi possível sair', 'Confira sua conexão e tente novamente para desativar os avisos deste aparelho.');
    } finally {
      setSaindo(false);
    }
  }

  const resumoPets = pets.length === 1 ? '1 pet' : `${pets.length} pets`;

  function avaliar() {
    abrirAvaliacaoNaLoja().then(
      (abriu) => {
        if (!abriu) Alert.alert('Ainda não dá para avaliar', 'A página do PetLive na loja ainda não está disponível. Obrigado pela vontade de ajudar!');
      },
      () => Alert.alert('Não deu para abrir a loja', 'Tente de novo em instantes.'),
    );
  }

  const linhas: { grupo?: 'Cuidar junto' | 'Mais'; rotulo: string; icone: NomeIcone; acao: () => void }[] = [
    { rotulo: 'Editar perfil', icone: 'pessoa', acao: () => router.push('/meus-dados') },
    { rotulo: 'Minha assinatura', icone: 'coroa', acao: () => router.push('/premium/assinatura') },
    { rotulo: 'Notificações', icone: 'sino', acao: () => router.push('/avisos') },
    { grupo: 'Cuidar junto', rotulo: 'Guarda compartilhada', icone: 'pessoas', acao: () => router.push('/guarda') },
    ...(comunidade ? [{ grupo: 'Cuidar junto' as const, rotulo: 'Comunidade', icone: 'balao' as const, acao: () => router.push('/comunidade') }] : []),
    { grupo: 'Mais', rotulo: 'Lojas e serviços', icone: 'loja', acao: () => router.push('/lojas') },
    ...(tem.pedidos ? [{ grupo: 'Mais' as const, rotulo: 'Minhas solicitações', icone: 'sacola' as const, acao: () => router.push('/pedidos') }] : []),
    ...(tem.eventos ? [{ grupo: 'Mais' as const, rotulo: 'Meus eventos', icone: 'calendario' as const, acao: () => router.push('/eventos/meus') }] : []),
    ...(tem.parceiros ? [{ grupo: 'Mais' as const, rotulo: 'Plano e seguro pet', icone: 'escudo' as const, acao: () => router.push('/parceiros/seguro') }] : []),
    { rotulo: 'Privacidade e dados', icone: 'cadeado', acao: () => router.push('/privacidade') },
    ...(podeAvaliarNaLoja ? [{ grupo: 'Mais' as const, rotulo: 'Avaliar o PetLive', icone: 'estrela' as const, acao: avaliar }] : []),
  ];

  const textoPlano = plano.carregando
    ? 'Consultando seu plano…'
    : plano.erro
      ? 'Toque para consultar seu plano'
      : plano.plano === 'premium'
        ? 'Seu plano é Premium'
        : 'Pets ilimitados, PDF e guarda compartilhada';

  return (
    <View style={estilos.tela}>
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <HeroiOnda
          titulo={nomeExibido}
          subtitulo={[resumoPets, plano.plano === 'premium' ? 'Premium' : plano.carregando || plano.erro ? null : 'plano grátis', cidadePerfil || cidade].filter(Boolean).join(' · ')}
          onVoltar={() => (router.canGoBack() ? router.back() : router.navigate('/inicio'))}
          figura={
            <Tocavel accessibilityRole="button" accessibilityLabel="Editar perfil" onPress={() => router.push('/meus-dados')} style={estilos.avatar}>
              {fotoUrl ? <Image source={{ uri: fotoUrl }} style={estilos.avatarFoto} /> : <Text style={estilos.avatarLetra}>{inicial}</Text>}
              <View style={estilos.editar}>
                <Icone nome="lapis" size={16} cor={colors.white} />
              </View>
            </Tocavel>
          }
        >
          {telefone ? <Text style={estilos.telefone} numberOfLines={1}>{mascaraTelefone(telefone)}</Text> : null}
        </HeroiOnda>

        <View style={estilos.corpo}>
          {/* Sem celular: a clínica, o hotel e o cuidador não têm como falar com o tutor. */}
          {nome !== null && !telefone ? (
            <Tocavel accessibilityRole="button" onPress={() => router.push('/meus-dados')} style={estilos.semCelular}>
              <Icone nome="telefone" size={20} cor={colors.warningText} />
              <View style={estilos.flex1}>
                <Text style={estilos.semCelularTitulo}>Adicione seu celular</Text>
                <Text style={estilos.semCelularTexto}>Para a clínica e o cuidador falarem com você pela carteirinha.</Text>
              </View>
            </Tocavel>
          ) : null}

          <Surgir indice={1}>
            <Tocavel
              accessibilityRole="button"
              accessibilityLabel="Consultar plano e conhecer o Premium"
              onPress={() => router.push('/premium')}
              escala={0.98}
              style={estilos.premium}
            >
              <View style={estilos.premiumIcone}>
                <CrownSimple size={22} color={colors.premiumText} weight="fill" />
              </View>
              <View style={estilos.flex1}>
                <Text style={estilos.premiumTitulo}>PetLive Premium</Text>
                <Text style={estilos.premiumTexto} numberOfLines={2}>{textoPlano}</Text>
              </View>
              <Icone nome="seta" size={18} cor={colors.premiumText} />
            </Tocavel>
          </Surgir>

          {(['Conta', 'Cuidar junto', 'Mais'] as const).map((grupo, i) => {
            const doGrupo = linhas.filter((l) => (l.grupo ?? 'Conta') === grupo);
            return doGrupo.length ? (
              <Surgir key={grupo} indice={i + 2} style={estilos.grupo}>
                <SecaoRotulo texto={grupo} />
                <Lista>
                  {doGrupo.map((linha) => <Linha key={linha.rotulo} titulo={linha.rotulo} icone={linha.icone} tom="azul" onPress={linha.acao} />)}
                </Lista>
              </Surgir>
            ) : null;
          })}

          <Pressable
            accessibilityRole="button"
            disabled={saindo}
            onPress={sair}
            hitSlop={8}
            style={({ pressed }) => [estilos.sair, (pressed || saindo) && { opacity: 0.6 }]}
          >
            <Text style={estilos.sairTexto}>{saindo ? 'Saindo…' : 'Sair da conta'}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: 12 },
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingBottom: 48 },
  flex1: { flex: 1, minWidth: 0 },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 4,
    borderColor: colors.white,
    backgroundColor: '#BFE6FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFoto: { width: 80, height: 80, borderRadius: 40 },
  avatarLetra: { fontSize: 34, fontFamily: fontFamily.extraBold, color: colors.primaryDeep },
  editar: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.white,
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  telefone: { fontSize: 14, lineHeight: 20, marginTop: 2, fontFamily: fontFamily.semiBold, color: colors.primaryDeep },
  corpo: { paddingHorizontal: 20, gap: 12 },
  semCelular: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.warningSurface, borderRadius: 24, padding: 16 },
  semCelularTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  semCelularTexto: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.warningText },
  premium: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.premiumSurface,
    borderRadius: 24,
    padding: 16,
  },
  premiumIcone: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  premiumTitulo: { fontSize: 16, fontFamily: fontFamily.bold, color: colors.black },
  premiumTexto: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.regular, color: colors.premiumText },
  sair: { alignSelf: 'center', paddingVertical: 14, marginTop: 4 },
  sairTexto: { fontSize: 15, fontFamily: fontFamily.bold, color: colors.healthText },
});
