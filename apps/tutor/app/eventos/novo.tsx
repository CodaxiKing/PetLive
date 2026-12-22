import { CaixaFoto } from '../../src/components/CaixaFoto';
import { CampoDataHora } from '../../src/components/CampoDataHora';
import { PILULA, Aviso, Linha, Lista, RotuloCampo } from '../../src/components/Design';
import { Campo } from '../../src/components/Campo';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../src/auth/AuthProvider';
import { SeletorLocalEvento } from '../../src/mapa/SeletorLocalEvento';
import { enviarFotoEvento } from '../../src/mapa/fotoEvento';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { supabase } from '../../src/lib/supabase';
import { colors } from '../../src/theme/colors';
import { spacing } from '../../src/theme/tokens';
import { typography } from '../../src/theme/typography';
import { atualizarEvento, carregarEventoEditavel, TIPO_EVENTO, type EventoMapa } from '../../src/mapa/eventos';

import { isoLocal, validarFormularioEvento } from '../../src/mapa/formularioEvento';
import { HeroiOnda } from '../../src/components/HeroiOnda';
import { textoDeErro } from '../../src/lib/erros';

type Tipo = EventoMapa['tipo'];
const TIPOS: Tipo[] = ['adocao', 'vacinacao', 'passeio', 'encontro', 'palestra', 'outro'];
export default function NovoEvento() {
  const { user } = useAuth();
  const [seletorAberto, setSeletorAberto] = useState(false);
  const [foto, setFoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [fotoAtual, setFotoAtual] = useState<string | null>(null);
  const fotoEnviada = useRef<{ uri: string; url: string } | null>(null);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editando = typeof id === 'string';
  const [inicio, setInicio] = useState(() => isoLocal(new Date(Date.now() + 86400000)));
  const [fim, setFim] = useState(() => isoLocal(new Date(Date.now() + 93600000)));
  const [titulo, setTitulo] = useState('');
  const [tipo, setTipo] = useState<Tipo>('encontro');
  const [descricao, setDescricao] = useState('');
  const [local, setLocal] = useState('');
  const [modoLocal, setModoLocal] = useState<'ponto' | 'google'>('ponto');
  const [placeId, setPlaceId] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [gratuito, setGratuito] = useState(true);
  const [preco, setPreco] = useState('');
  const [ingresso, setIngresso] = useState('');
  const [vagas, setVagas] = useState('');
  const [enviando, setEnviando] = useState(false);
  const enviandoRef = useRef(false);
  const [idCarregado, setIdCarregado] = useState<string | null>(null);
  const [falhaCarga, setFalhaCarga] = useState<{ id: string; mensagem: string } | null>(null);
  const erroCarga = falhaCarga && falhaCarga.id === id ? falhaCarga.mensagem : null;
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!id) return;
    let ativo = true;
    carregarEventoEditavel(id).then((evento) => {
      if (!ativo) return;
      if (!['em_analise', 'publicado', 'ajuste_solicitado'].includes(evento.status)) throw new Error('Este evento não pode mais ser editado.');
      setFotoAtual(evento.foto_url);
      setTitulo(evento.titulo); setTipo(evento.tipo); setDescricao(evento.descricao);
      setInicio(isoLocal(new Date(evento.inicio_em))); setFim(isoLocal(new Date(evento.fim_em)));
      setLocal(evento.local_nome); setModoLocal(evento.place_id ? 'google' : 'ponto');
      setPlaceId(evento.place_id ?? ''); setLat(evento.lat == null ? '' : String(evento.lat)); setLng(evento.lng == null ? '' : String(evento.lng));
      setGratuito(evento.gratuito); setPreco(evento.preco_centavos == null ? '' : (evento.preco_centavos / 100).toFixed(2));
      setIngresso(evento.ingresso_url ?? ''); setVagas(evento.vagas == null ? '' : String(evento.vagas));
      setIdCarregado(id);
    }).catch((erro: Error) => { if (ativo) setFalhaCarga({ id, mensagem: textoDeErro(erro) }); });
    return () => { ativo = false; };
  }, [id, tentativa]);

  async function escolherFoto() {
    if (enviandoRef.current) return;
    try {
      const resultado = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.8 });
      if (resultado.canceled) return;
      const escolhida = resultado.assets[0];
      if (escolhida.fileSize && escolhida.fileSize > 5 * 1024 * 1024) throw new Error('A foto deve ter até 5 MB.');
      setFoto(escolhida);
    } catch (e) { Alert.alert('Não foi possível selecionar a foto', textoDeErro(e, 'Tente novamente.')); }
  }

  async function enviar() {
    if (enviandoRef.current || (editando && idCarregado !== id)) return;
    enviandoRef.current = true;
    setEnviando(true);
    let sucesso = false;
    try {
      const { dataInicio, dataFim, latitude, longitude, precoCentavos, numeroVagas } = validarFormularioEvento({
        titulo, descricao, local, inicio, fim, modoLocal, placeId, lat, lng, gratuito, preco, ingresso, vagas,
      });
      let fotoUrl = fotoAtual;
      if (foto) {
        if (!user) throw new Error('Entre novamente para enviar a foto.');
        if (fotoEnviada.current?.uri !== foto.uri) {
          const enviada = await enviarFotoEvento(user.id, foto);
          fotoEnviada.current = { uri: foto.uri, url: enviada.url };
        }
        fotoUrl = fotoEnviada.current.url;
      }
      const payload = {
        p_titulo: titulo.trim(), p_tipo: tipo, p_descricao: descricao.trim(),
        p_inicio_em: dataInicio.toISOString(), p_fim_em: dataFim.toISOString(), p_local_nome: local.trim(),
        p_place_id: modoLocal === 'google' ? placeId.trim() : null,
        p_lat: modoLocal === 'ponto' ? latitude : null, p_lng: modoLocal === 'ponto' ? longitude : null,
        p_foto_url: fotoUrl, p_gratuito: gratuito,
        p_preco_centavos: gratuito ? null : precoCentavos, p_ingresso_url: gratuito ? null : ingresso.trim(),
        p_vagas: numeroVagas,
      };
      if (editando && id) {
        await atualizarEvento(id, {
          titulo: titulo.trim(), tipo, descricao: descricao.trim(), inicio_em: dataInicio.toISOString(), fim_em: dataFim.toISOString(), local_nome: local.trim(),
          place_id: modoLocal === 'google' ? placeId.trim() : null, lat: modoLocal === 'ponto' ? latitude : null, lng: modoLocal === 'ponto' ? longitude : null,
          foto_url: fotoUrl, gratuito, preco_centavos: gratuito ? null : precoCentavos, ingresso_url: gratuito ? null : ingresso.trim(), vagas: numeroVagas,
        });
      } else {
        const { error } = await supabase.rpc('evento_criar', payload);
        if (error) throw new Error(error.message);
      }
      sucesso = true;
      Alert.alert(editando ? 'Evento atualizado' : 'Evento enviado', editando ? 'Confira o estado atualizado em Meus eventos. Mudanças de data, horário ou local voltam para análise.' : 'Acompanhe a publicação ou análise em Meus eventos.', [{ text: 'Ver meus eventos', onPress: () => router.replace('/eventos/meus') }], { cancelable: false });
    } catch (erro) {
      Alert.alert('Não foi possível enviar o evento', textoDeErro(erro, 'Tente novamente.'));
    } finally {
      if (!sucesso) { enviandoRef.current = false; setEnviando(false); }
    }
  }

  if (editando && idCarregado !== id) return <View style={[estilos.tela, estilos.conteudo, estilos.semTopo]}>
    <Pressable accessibilityRole="button" onPress={() => router.replace('/eventos/meus')}><Text style={estilos.voltarTexto}>Voltar aos meus eventos</Text></Pressable>
    {erroCarga ? <><Text accessibilityRole="alert" style={estilos.ajuda}>{erroCarga}</Text><Pressable accessibilityRole="button" onPress={() => { setFalhaCarga(null); setTentativa((n) => n + 1); }}><Text style={estilos.voltarTexto}>Tentar novamente</Text></Pressable></> : <ActivityIndicator accessibilityLabel="Carregando evento para edição" color={colors.primaryDeep} />}
  </View>;

  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeroiOnda
        icone="calendario"
        subtitulo="Passa por análise antes de aparecer"
        titulo={editando ? 'Editar evento' : 'Criar evento'}
        onVoltar={() => (router.canGoBack() ? router.back() : router.replace('/eventos/meus'))}
      />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled">
        <Text style={estilos.ajuda}>{editando ? 'Mudar data, horário ou local envia o evento novamente para análise.' : 'Você pode enviar até 3 eventos por mês. Organizadores verificados publicam direto; os demais passam por análise.'}</Text>

        <Campo rotulo="Título" value={titulo} onChangeText={setTitulo} maxLength={100} placeholder="Ex.: Feira de adoção responsável" />

        <View style={estilos.grupo}>
        <RotuloCampo texto="Tipo de evento" />
        <View style={estilos.opcoes}>{TIPOS.map((item) => (
          <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: tipo === item }} onPress={() => setTipo(item)} style={[estilos.opcao, tipo === item && estilos.opcaoAtiva]}>
            <Text style={[estilos.opcaoTexto, tipo === item && estilos.opcaoTextoAtiva]}>{TIPO_EVENTO[item]}</Text>
          </Pressable>
        ))}</View>
        </View>

        <Campo rotulo="Descrição" value={descricao} onChangeText={setDescricao} maxLength={3000} multiline placeholder="Conte o que vai acontecer, para quem é e o que os participantes devem saber." />

        <CampoDataHora rotuloData="Data de início" rotuloHora="Início" valor={inicio} onMudar={setInicio} />
        <CampoDataHora rotuloData="Data do fim" rotuloHora="Fim" valor={fim} onMudar={setFim} />

        <Campo rotulo="Local" value={local} onChangeText={setLocal} maxLength={160} placeholder="Nome do parque ou estabelecimento público" />
        <Lista>
          <Linha
            icone="local"
            titulo={modoLocal === 'google' && placeId ? 'Lugar do Google selecionado' : lat && lng ? 'Ponto marcado no mapa' : 'Escolher local no mapa'}
            sub={placeId || (lat && lng) ? 'Toque para alterar' : 'Marque o ponto de encontro'}
            onPress={enviando ? undefined : () => setSeletorAberto(true)}
          />
        </Lista>
        <CaixaFoto titulo="Foto de divulgação" sub="Opcional, até 5 MB" uri={foto?.uri ?? fotoAtual} desabilitado={enviando} onPress={() => void escolherFoto()} />
        {foto || fotoAtual ? (
          <Pressable accessibilityRole="button" disabled={enviando} onPress={() => { setFoto(null); setFotoAtual(null); }} style={estilos.remover}>
            <Text style={estilos.voltarTexto}>Remover foto</Text>
          </Pressable>
        ) : null}
        <Text style={estilos.dica}>A foto será pública. Evite documentos e dados pessoais.</Text>

        <View style={estilos.grupo}>
        <RotuloCampo texto="Entrada" />
        <View style={estilos.opcoes}>
          {[true, false].map((valor) => <Pressable key={String(valor)} accessibilityRole="button" accessibilityState={{ selected: gratuito === valor }} onPress={() => setGratuito(valor)} style={[estilos.opcao, gratuito === valor && estilos.opcaoAtiva]}>
            <Text style={[estilos.opcaoTexto, gratuito === valor && estilos.opcaoTextoAtiva]}>{valor ? 'Gratuita' : 'Paga (link externo)'}</Text>
          </Pressable>)}
        </View>
        </View>
        {!gratuito ? <>
          <Campo rotulo="Preço em reais" placeholder="Ex.: 25,00" value={preco} onChangeText={setPreco} keyboardType="decimal-pad" />
          <Campo rotulo="Link do ingresso" placeholder="https://site-do-organizador.com" value={ingresso} onChangeText={setIngresso} keyboardType="url" autoCapitalize="none" />
        </> : null}

        <Campo rotulo="Vagas (opcional)" value={vagas} onChangeText={setVagas} keyboardType="number-pad" placeholder="Sem limite" />

        <Aviso titulo="Evento em local público" sub="O organizador é responsável pelo evento. Não divulgue telefone ou endereço residencial de pessoas." />
        <BotaoPrimario titulo={editando ? 'Salvar alterações' : 'Enviar para análise'} onPress={enviar} carregando={enviando} estilo={estilos.botaoEnviar} />
      </ScrollView>
      {seletorAberto ? <SeletorLocalEvento inicial={lat && lng ? { lat: Number(lat), lng: Number(lng) } : null} onFechar={() => setSeletorAberto(false)} onEscolher={(escolha) => {
        setModoLocal(escolha.modo);
        if (escolha.modo === 'google') { setPlaceId(escolha.placeId); setLat(''); setLng(''); }
        else { setPlaceId(''); setLat(String(escolha.ponto.lat)); setLng(String(escolha.ponto.lng)); }
        setSeletorAberto(false);
      }} /> : null}
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: 8 },
  remover: { minHeight: 44, justifyContent: 'center', alignSelf: 'center' },
  // Versão 2: voltar e título na mesma linha.
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 48, gap: spacing.sm },
  semTopo: { paddingTop: 58 },
  voltarTexto: { ...typography.captionMedium, color: colors.primaryDeep },
  ajuda: { ...typography.body, color: colors.textMuted, marginBottom: spacing.md },
  dica: { ...typography.caption, color: colors.textMuted },
  opcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  opcao: PILULA.base,
  opcaoAtiva: PILULA.ativa,
  opcaoTexto: PILULA.texto,
  opcaoTextoAtiva: PILULA.textoAtivo,
  botaoEnviar: { marginTop: spacing.lg },
});
