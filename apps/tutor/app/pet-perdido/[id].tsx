import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { HeroiOnda } from '../../src/components/HeroiOnda';
import { Aviso, Linha, Lista, SecaoRotulo, TextoFim } from '../../src/components/Design';
import { mensagemDeErro } from '../../src/lib/cacheOffline';
import {
  abrirAlerta,
  carregarAvistamentos,
  encerrarAlerta,
  haQuanto,
  linkMapa,
  renovarAlerta,
  urlFotoAvistamento,
  type AlertaAberto,
  type Avistamento,
} from '../../src/perdido/perdido';
import { MiniMapa } from '../../src/mapa/MiniMapa';
import { artigo } from '../../src/pets/artigo';
import { usePets } from '../../src/pets/PetsProvider';
import { colors } from '../../src/theme/colors';
import { fontFamily } from '../../src/theme/typography';
import { textoDeErro } from '../../src/lib/erros';

const STATUS: Record<string, string> = { encontrado: 'Encontrado', encerrado: 'Encerrado', expirado: 'Expirou' };

/** Alerta em andamento, para o tutor: quem viu, renovar e encerrar (BUSINESS.md 5.29). */
export default function AlertaDoTutor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { pets } = usePets();
  const [alerta, setAlerta] = useState<AlertaAberto | null>(null);
  const [avistamentos, setAvistamentos] = useState<Avistamento[]>([]);
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [agindo, setAgindo] = useState(false);

  const carregar = useCallback(() => {
    if (!id) return;
    Promise.all([abrirAlerta(id), carregarAvistamentos(id)]).then(
      ([a, lista]) => {
        if (!a.encontrado || !('dono' in a) || !a.dono) {
          setErro('Este alerta não está disponível nesta conta.');
          return;
        }
        setAlerta(a);
        setAvistamentos(lista);
        lista.filter((v) => v.foto_path).forEach((v) => urlFotoAvistamento(v.foto_path as string).then((url) => url && setFotos((f) => ({ ...f, [v.id]: url }))));
      },
      (e: unknown) => setErro(mensagemDeErro(textoDeErro(e))),
    );
  }, [id]);
  useFocusEffect(carregar);

  const agir = (acao: () => Promise<void>, depois?: () => void) => {
    setAgindo(true);
    acao().then(
      () => {
        carregar();
        depois?.();
      },
      (e: unknown) => Alert.alert('Não deu certo', mensagemDeErro(textoDeErro(e))),
    ).finally(() => setAgindo(false));
  };

  // O alerta não traz o sexo do pet: vem do cadastro.
  const a = artigo(pets.find((p) => p.id === (alerta && alerta.pet.id)));

  function encerrar() {
    if (!alerta) return;
    Alert.alert(`Encerrar o alerta d${a} ${alerta.pet.nome}?`, 'Quem recebeu deixa de ver o alerta e o QR volta ao normal.', [
      { text: 'Voltar', style: 'cancel' },
      { text: 'Cancelar alerta', style: 'destructive', onPress: () => agir(() => encerrarAlerta(alerta.id, false)) },
      { text: 'Encontrei!', onPress: () => agir(() => encerrarAlerta(alerta.id, true), () => Alert.alert('Que bom!', `${alerta.pet.nome} está de volta. O alerta foi encerrado.`)) },
    ]);
  }

  if (!alerta) {
    return (
      <View style={[estilos.tela, estilos.centro]}>
        {erro ? <Text style={estilos.erro}>{erro}</Text> : <ActivityIndicator color={colors.primaryDeep} />}
      </View>
    );
  }

  const ativo = alerta.status === 'ativo';
  const abrirPonto = (id: string) => {
    const ponto = avistamentos.find((v) => v.id === id) ?? alerta;
    Linking.openURL(linkMapa(ponto.lat, ponto.lng));
  };
  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="megafone" tema="sos" subtitulo={ativo ? `Alerta ativo · sumiu ${haQuanto(alerta.visto_em)}` : STATUS[alerta.status]} titulo={`Procurando ${a} ${alerta.pet.nome}`} />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <MiniMapa
          pontos={[...avistamentos.map((v) => ({ id: v.id, lat: v.lat, lng: v.lng, marca: 'visto' as const })), { id: 'sumiu', lat: alerta.lat, lng: alerta.lng, marca: 'pet' as const }]}
          onPonto={abrirPonto}
        />
        <Lista>
          <Linha
            icone="local"
            tom="perigo"
            titulo="Último lugar visto"
            sub={`Raio de ${alerta.raio_km} km · ${ativo ? `vale até ${new Date(alerta.expira_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}` : 'encerrado'}`}
            direita={<TextoFim texto="Ver" />}
            rotuloAcessivel="Ver o último lugar no mapa"
            onPress={() => abrirPonto('sumiu')}
          />
        </Lista>
        {alerta.mensagem ? <Text style={estilos.recado}>“{alerta.mensagem}”</Text> : null}

        <SecaoRotulo texto={avistamentos.length ? `Quem avisou (${avistamentos.length})` : 'Quem avisou'} />
        {avistamentos.length === 0 ? (
          <Text style={estilos.vazio}>Ninguém avisou ainda. Compartilhe o alerta com vizinhos e grupos do bairro.</Text>
        ) : (
          <Lista>
            {avistamentos.map((v) => (
              <Linha
                key={v.id}
                icone={v.com_a_pessoa ? 'pessoa' : v.origem === 'qr' ? 'qr' : 'olho'}
                tom={v.com_a_pessoa ? 'ok' : 'azul'}
                esquerda={fotos[v.id] ? <Image source={{ uri: fotos[v.id] }} style={estilos.foto} /> : undefined}
                titulo={`${v.com_a_pessoa ? 'Está com uma pessoa' : v.origem === 'qr' ? 'Pelo QR da coleira' : `Vist${a} por alguém`} · ${haQuanto(v.visto_em)}`}
                sub={v.mensagem ?? (v.origem === 'qr' ? 'Pelo QR da coleira' : 'Pelo app')}
                linhasSub={3}
                direita={<TextoFim texto="Ver" />}
                onPress={() => abrirPonto(v.id)}
              />
            ))}
          </Lista>
        )}
        <Aviso titulo="Combine em local público" sub="Por segurança, você não vê quem avisou. Leve alguém com você na devolução." />
      </ScrollView>
      {ativo ? (
        <View style={estilos.rodape}>
          <BotaoPrimario titulo="Encontrei / encerrar" carregando={agindo} onPress={encerrar} />
          <View style={estilos.acoes}>
            <BotaoPrimario
              claro
              titulo="Compartilhar"
              estilo={estilos.celula}
              onPress={() => Share.share({ message: `${alerta.pet.nome} sumiu ${haQuanto(alerta.visto_em)} perto daqui. Se vir, avise pelo PetLive ou pelo QR da coleira. ${linkMapa(alerta.lat, alerta.lng)}` })}
            />
            <BotaoPrimario claro titulo="Renovar 7 dias" estilo={estilos.celula} desabilitado={agindo} onPress={() => agir(() => renovarAlerta(alerta.id), () => Alert.alert('Alerta renovado', 'Vale por mais 7 dias.'))} />
          </View>
        </View>
      ) : (
        <View style={estilos.rodape}>
          <BotaoPrimario titulo="Voltar" onPress={() => router.back()} />
        </View>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  centro: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, gap: 12 },
  recado: { fontFamily: fontFamily.semiBold, fontSize: 16, lineHeight: 23, color: colors.black, paddingHorizontal: 4 },
  vazio: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted, backgroundColor: colors.surface, borderRadius: 24, padding: 16 },
  foto: { width: 48, height: 48, borderRadius: 14 },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.danger, textAlign: 'center' },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, gap: 10 },
  acoes: { flexDirection: 'row', gap: 10 },
  celula: { flex: 1, minWidth: 0 },
});
