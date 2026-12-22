import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '../src/auth/AuthProvider';
import { carregarCompartilhamentos, textoCompartilhamento, type ResumoCompartilhamentos } from '../src/privacidade/compartilhamentos';
import { HeroiOnda } from '../src/components/HeroiOnda';
import { Apoio, Aviso, Linha, Lista, SecaoRotulo } from '../src/components/Design';
import { Interruptor } from '../src/components/Interruptor';
import {
  carregarConsentimentos,
  registrarConsentimento,
  type EstadoConsentimento,
  type TipoConsentimento,
} from '../src/privacidade/consentimentos';
import {
  cancelarExclusaoConta,
  carregarEstadoPrivacidade,
  type EstadoPrivacidade,
  exportarMeusDados,
  solicitarExclusaoConta,
} from '../src/privacidade/conta';
import { colors } from '../src/theme/colors';
import { typography } from '../src/theme/typography';
import { textoDeErro } from '../src/lib/erros';

type Alternavel = { tipo: TipoConsentimento; rotulo: string; descricao: string };

const ALTERNAVEIS: Alternavel[] = [
  { tipo: 'localizacao', rotulo: 'Localização', descricao: 'Mapa, SOS, clima e lugares perto' },
  { tipo: 'dicas_novidades', rotulo: 'Dicas e novidades', descricao: 'Avisos que não são de saúde' },
];

/**
 * Privacidade e dados (tela 99, protótipo PrivacidadeDados; board P0
 * "Privacidade e dados: consentimentos, quem acessa os dados do pet,
 * exportar e excluir conta"). Cada mudança de consentimento é uma nova
 * linha no log (LGPD). Cuidadores e fichas de emergência chegam na Fase 2;
 * até lá a seção mostra que só o tutor vê os dados.
 */
export default function Privacidade() {
  const { user } = useAuth();
  const [exclusao, setExclusao] = useState<EstadoPrivacidade | null>(null);
  const [erroConsulta, setErroConsulta] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [acessos, setAcessos] = useState<ResumoCompartilhamentos | null>(null);
  const geracao = useRef(0);
  const [estados, setEstados] = useState<Record<string, EstadoConsentimento>>({});
  const [processando, setProcessando] = useState(false);

  const recarregar = useCallback(() => {
    const token = ++geracao.current;
    setExclusao(null); setEstados({}); setAcessos(null); setErroConsulta(null); setCarregando(true); setProcessando(false);
    if (!user) { setCarregando(false); return; }
    Promise.all([carregarConsentimentos(), carregarEstadoPrivacidade(user.id), carregarCompartilhamentos(user.id)]).then(
      ([lista, estado, resumo]) => {
        if (token !== geracao.current) return;
        const porTipo: Record<string, EstadoConsentimento> = {};
        for (const estado of lista) porTipo[estado.tipo] = estado;
        setEstados(porTipo);
        setExclusao(estado);
        setAcessos(resumo);
      },
      (e) => { if (token === geracao.current) setErroConsulta(textoDeErro(e)); },
    ).finally(() => { if (token === geracao.current) setCarregando(false); });
  }, [user]);

  useFocusEffect(useCallback(() => { recarregar(); return () => { geracao.current++; }; }, [recarregar]));

  async function alternar(item: Alternavel) {
    if (processando || carregando || erroConsulta) return;
    const token = geracao.current;
    const ligado = !(estados[item.tipo]?.aceito === true);
    setProcessando(true);
    try {
      await registrarConsentimento(item.tipo, ligado);
      if (token === geracao.current) recarregar();
    } catch (e) {
      if (token === geracao.current) Alert.alert('Não foi possível salvar', textoDeErro(e));
    } finally {
      if (token === geracao.current) setProcessando(false);
    }
  }

  function exportar() {
    if (processando) return;
    const token = geracao.current;
    setProcessando(true);
    exportarMeusDados()
      .catch((e) => { if (token === geracao.current) Alert.alert('Não foi possível exportar', textoDeErro(e)); })
      .finally(() => { if (token === geracao.current) setProcessando(false); });
  }

  function excluirConta() {
    if (processando || !user || !exclusao?.podeSolicitar) return;
    const token = geracao.current;
    Alert.alert(
      'Excluir conta?',
      'Sua conta, pets, remédios, lembretes e fotos serão apagados em 30 dias. Até lá você pode cancelar aqui.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () => {
            if (token !== geracao.current) return;
            setProcessando(true);
            solicitarExclusaoConta(user.id)
              .then(() => { if (token === geracao.current) recarregar(); })
              .catch((e) =>
                token === geracao.current && Alert.alert('Não foi possível pedir', textoDeErro(e)),
              )
              .finally(() => { if (token === geracao.current) setProcessando(false); });
          },
        },
      ],
    );
  }

  function cancelarExclusao() {
    if (processando || !user || !exclusao?.pedidoId || !exclusao.podeCancelar) return;
    const token = geracao.current;
    setProcessando(true);
    cancelarExclusaoConta(user.id, exclusao.pedidoId)
      .then(() => { if (token === geracao.current) recarregar(); })
      .catch((e) => { if (token === geracao.current) Alert.alert('Não foi possível cancelar', textoDeErro(e)); })
      .finally(() => { if (token === geracao.current) setProcessando(false); });
  }


  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="cadeado" subtitulo="Conta" titulo="Privacidade e dados" />

      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <SecaoRotulo texto="Consentimentos" />
        <View style={estilos.lista}>
          {ALTERNAVEIS.map((item, i) => (
            <View key={item.tipo} style={[estilos.consentimento, i > 0 && estilos.divisoria]}>
              <View style={estilos.flex}>
                <Text style={estilos.consentimentoRotulo}>{item.rotulo}</Text>
                <Text style={estilos.consentimentoDescricao}>{item.descricao}</Text>
              </View>
              <Interruptor
                ligado={estados[item.tipo]?.aceito === true}
                rotulo={item.rotulo}
                desabilitado={processando || carregando || Boolean(erroConsulta)}
                onToggle={() => alternar(item)}
              />
            </View>
          ))}
        </View>
        <Lista>
          <Linha titulo="Termos de uso e política de privacidade" sub="Ler e rever o aceite" icone="escudo" tom="azul" onPress={() => router.push('/termos')} />
          <Linha titulo="Permissões do aparelho" sub="Avisos e localização" icone="sino" tom="azul" onPress={() => router.push('/permissoes')} />
        </Lista>

        <SecaoRotulo texto="Quem vê os dados do pet" />
        <Lista>
          <Linha titulo="Guarda compartilhada" sub={textoCompartilhamento(acessos?.familia ?? null, 'vínculos com acesso pelo Premium')} icone="pessoas" tom="roxo" />
          <Linha titulo="Cuidadores" sub={textoCompartilhamento(acessos?.cuidadores ?? null, 'acessos no período vigente')} icone="pessoas" tom="roxo" />
          <Linha titulo="Fichas e carteirinhas por link" sub={textoCompartilhamento(acessos?.fichas ?? null, 'links ativos')} icone="compartilhar" tom="azul" />
          <Linha titulo="QR da coleira" sub={textoCompartilhamento(acessos?.qrs ?? null, 'pets com QR ativo')} icone="grade" tom="azul" />
        </Lista>
        <Apoio texto="Confira os acessos de cada pet na carteirinha, em Cuidador e no QR da coleira. Links públicos podem ser abertos por quem os recebe." />

        <SecaoRotulo texto="Mapas e lugares" />
        <Lista>
          <Linha titulo="Créditos dos mapas" sub="OpenStreetMap, Overture Maps e Foursquare" icone="local" tom="neutro" onPress={() => Linking.openURL('https://petlive.app/creditos').catch(() => undefined)} />
        </Lista>

        <SecaoRotulo texto="Meus dados" />
        {carregando ? <ActivityIndicator color={colors.primaryDeep} /> : null}
        {erroConsulta ? <Aviso titulo="Não foi possível consultar seus pedidos" sub={erroConsulta} tom="perigo" acao="Tentar de novo" onAcao={recarregar} /> : null}
        <Lista>
          <Linha titulo="Exportar meus dados" sub="Arquivo com tudo, para salvar ou enviar" icone="livro" tom="neutro" onPress={processando ? undefined : exportar} />
          {exclusao?.pedidoId ? (
            <Linha
              titulo={exclusao.executarEm ? `Exclusão agendada para ${exclusao.executarEm.toLocaleDateString('pt-BR')}` : 'Pedido de exclusão registrado'}
              sub={exclusao.podeCancelar ? 'Toque para cancelar a exclusão' : 'Pedido em processamento'}
              icone="bandeira"
              tom="perigo"
              onPress={processando || !exclusao.podeCancelar ? undefined : cancelarExclusao}
            />
          ) : (
            <Linha
              titulo="Excluir minha conta"
              sub={exclusao?.podeSolicitar ? 'Apaga a conta e os dados em 30 dias' : 'Solicitação pelo app temporariamente indisponível'}
              icone="bandeira"
              tom="perigo"
              onPress={processando || !exclusao?.podeSolicitar ? undefined : excluirConta}
            />
          )}
        </Lista>
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40, gap: 12 },
  lista: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 16 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  consentimento: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  consentimentoRotulo: { fontSize: 14, lineHeight: 19, fontFamily: typography.h1.fontFamily, color: colors.black },
  consentimentoDescricao: { ...typography.small, color: colors.textMuted },
});
