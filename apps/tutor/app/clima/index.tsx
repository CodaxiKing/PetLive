import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '../../src/auth/AuthProvider';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { Aviso, Destaque, Etiqueta, Linha, Lista, SecaoRotulo } from '../../src/components/Design';
import { HeroiOnda } from '../../src/components/HeroiOnda';
import { Icone, type NomeIcone } from '../../src/components/Icone';
import type { TemaTopo } from '../../src/components/OndaTopo';
import { carregarClima, type Clima, type Resumo, type Situacao } from '../../src/clima/clima';
import { EscolherRegiao } from '../../src/clima/EscolherRegiao';
import { GraficoHoras } from '../../src/clima/GraficoHoras';
import { quandoChove, tituloClima } from '../../src/clima/textos';
import { textoDeErro } from '../../src/lib/erros';
import { agendarLocal, pedirPermissao } from '../../src/notificacoes/notificacoes';
import { AvatarPet } from '../../src/pets/AvatarPet';
import { usePets } from '../../src/pets/PetsProvider';
import { colors } from '../../src/theme/colors';
import { fontFamily } from '../../src/theme/typography';

const TOPO: Record<Situacao, { tema: TemaTopo; icone: NomeIcone }> = {
  extremo: { tema: 'sos', icone: 'alerta' },
  chuva: { tema: 'azul', icone: 'gota' },
  calor: { tema: 'azul', icone: 'sol' },
  atencao: { tema: 'azul', icone: 'sol' },
  frio: { tema: 'azul', icone: 'cama' },
  bom: { tema: 'ok', icone: 'passeio' },
};

/**
 * Clima para o pet (canvas "Calor e clima"): uma tela só, que muda com o
 * tempo da região. O servidor decide o risco; aqui só mostramos.
 */
export default function TelaClima() {
  const { user } = useAuth();
  const tutorId = user?.id;
  const [clima, setClima] = useState<Clima | null | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);
  const versao = useRef(0);

  const carregar = useCallback((forcar = false) => {
    if (!tutorId) return;
    const token = ++versao.current;
    setErro(null);
    carregarClima(tutorId, forcar).then(
      (c) => { if (token === versao.current) setClima(c); },
      (e) => { if (token === versao.current) setErro(textoDeErro(e)); },
    );
  }, [tutorId]);
  useFocusEffect(useCallback(() => { carregar(); return () => { versao.current++; }; }, [carregar]));

  const r = erro ? null : clima?.resumo;
  const topo = r ? TOPO[r.situacao] : { tema: 'azul' as const, icone: 'sol' as const };
  return (
    <View style={estilos.tela}>
      <HeroiOnda
        icone={topo.icone}
        tema={topo.tema}
        subtitulo={r ? clima?.regiao.nome : 'Alertas para o pet'}
        titulo={r ? tituloClima(r) : clima === null ? 'Clima onde você está' : 'Clima para o pet'}
      />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        {erro ? (
          <>
            <Aviso titulo="Tempo indisponível" sub={erro} acao="Tentar de novo" onAcao={() => carregar(true)} />
            <BotaoPrimario titulo="Alertas de clima" claro onPress={() => router.push('/clima/ajustes')} />
          </>
        ) : clima === undefined ? (
          <ActivityIndicator color={colors.primaryDeep} style={estilos.carregando} accessibilityLabel="Consultando o tempo" />
        ) : clima === null ? (
          <EscolherRegiao onPronto={() => { setClima(undefined); carregar(true); }} />
        ) : r ? (
          <>
            <Conteudo r={r} />
            <BotaoPrimario titulo="Alertas de clima" claro onPress={() => router.push('/clima/ajustes')} />
            {/* A licença da previsão (CC BY 4.0) pede o crédito com o link. */}
            <Pressable accessibilityRole="link" onPress={() => { Linking.openURL('https://creativecommons.org/licenses/by/4.0/deed.pt-br').catch(() => undefined); }} style={estilos.fonte}>
              <Text style={estilos.fonteTexto}>Previsão: MET Norway, licença CC BY 4.0. Risco para o pet calculado pelo PetLive.</Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Conteudo({ r }: { r: Resumo }) {
  switch (r.situacao) {
    case 'extremo': return <Extremo r={r} />;
    case 'chuva': return <Chuva r={r} />;
    case 'frio': return <Frio r={r} />;
    case 'bom': return <Bom r={r} />;
    default: return <Calor r={r} />;
  }
}

/** Número grande no alto, na cor da situação. */
function Numero({ rotulo, valor, sub, fundo, cor }: { rotulo: string; valor: string; sub?: string | null; fundo: string; cor: string }) {
  return (
    <View style={[estilos.numero, { backgroundColor: fundo }]}>
      <Text style={[estilos.numeroRotulo, { color: cor }]}>{rotulo}</Text>
      <Text style={estilos.numeroValor}>{valor}</Text>
      {sub ? <Text style={[estilos.numeroSub, { color: cor }]}>{sub}</Text> : null}
    </View>
  );
}

const sensacao = (r: Resumo) => (r.sensacao !== null && r.sensacao >= r.agora + 3 ? `Agora ${r.agora} °C, sensação de ${r.sensacao} °C` : `Agora ${r.agora} °C`);

function Calor({ r }: { r: Resumo }) {
  const { pets } = usePets();
  const temCao = pets.some((p) => p.especie === 'cao');
  const [lembrado, setLembrado] = useState(false);
  const hora = r.passeio.depois;
  const podeLembrar = temCao && r.dia === 'hoje' && hora !== null && new Date().getHours() < hora;

  async function lembrar() {
    if (hora === null) return;
    try {
      if ((await pedirPermissao()) !== 'concedida') {
        Alert.alert('Avisos desligados', 'Ligue as notificações do PetLive nas configurações do aparelho.');
        return;
      }
      const quando = new Date();
      quando.setHours(hora, 0, 0, 0);
      await agendarLocal('Hora de passear', 'O calor forte já passou. Sinta o chão com a mão antes de sair.', quando, { url: '/clima', identificador: 'clima-passeio' });
      setLembrado(true);
    } catch (e) {
      Alert.alert('Não deu para criar o lembrete', textoDeErro(e));
    }
  }

  return (
    <>
      <Numero rotulo={`Máxima de ${r.dia === 'hoje' ? 'hoje' : 'amanhã'}, por volta das ${r.maxima.hora}h`} valor={`${r.maxima.t} °C`} sub={sensacao(r)} fundo={colors.warningSurface} cor="#6E4F0E" />
      <Lista>
        <Linha titulo={r.frase} sub={temCao ? 'Fora disso, só saídas curtas na sombra' : 'Longe do sol da janela'} icone={temCao ? 'passeio' : 'casa'} tom="ok" />
      </Lista>
      {podeLembrar ? (
        <BotaoPrimario titulo={lembrado ? `Lembrete criado para as ${hora}h` : `Lembrar às ${hora}h`} desabilitado={lembrado} icone={<Icone nome="sino" size={20} espessura={2.2} />} onPress={lembrar} />
      ) : null}
      <GraficoHoras resumo={r} />
      {temCao ? (
        <>
          <SecaoRotulo texto="Antes de sair" />
          <Lista>
            <Linha titulo="Teste o chão com a mão" sub="Encoste as costas da mão por 7 segundos. Queimou você, queima a pata." linhasSub={3} icone="sol" tom="atencao" />
            <Linha titulo="Leve água fresca" sub="Ofereça a cada parada" icone="gota" tom="azul" />
            <Linha titulo="Prefira grama e sombra" sub="Pare se o pet deitar ou não quiser andar" icone="flor" tom="ok" />
          </Lista>
        </>
      ) : null}
      <PetsSensiveis r={r} />
      <Aviso titulo="Ofegante demais, baba ou fraqueza?" sub="Pode ser golpe de calor. Leve para a sombra e procure uma clínica." tom="perigo" />
      <BotaoPrimario titulo="Ver primeiros socorros" claro onPress={abrirSocorros} />
    </>
  );
}

function Extremo({ r }: { r: Resumo }) {
  return (
    <>
      <Numero rotulo="Risco alto para o pet" valor={`${r.agora} °C`} sub={r.sensacao !== null && r.sensacao > r.agora ? `Sensação de ${r.sensacao} °C` : null} fundo={colors.dangerSurface} cor={colors.emergency} />
      <SecaoRotulo texto="Faça agora" />
      <Lista>
        <Linha titulo="Traga o pet para a sombra" sub="Um lugar ventilado, longe do sol e do chão quente" icone="casa" tom="azul" />
        <Linha titulo="Troque a água" sub="Fresca e em mais de um pote" icone="gota" tom="azul" />
        <Linha titulo="Deixe o passeio para depois" sub={r.passeio.depois !== null ? `Melhor depois das ${r.passeio.depois}h` : 'Espere o calor passar'} icone="relogio" tom="azul" />
      </Lista>
      <Aviso titulo="Nunca deixe o pet no carro parado" sub="Nem com a janela aberta, nem por poucos minutos." tom="perigo" icone="carro" />
      <SecaoRotulo texto="Sinais de golpe de calor" />
      <Lista>
        <Linha titulo="Respiração muito ofegante e baba" icone="batimento" tom="perigo" />
        <Linha titulo="Língua ou gengiva muito vermelha" icone="coracao" tom="perigo" />
        <Linha titulo="Fraqueza, vômito ou desmaio" icone="alerta" tom="perigo" />
      </Lista>
      <BotaoPrimario titulo="Meu pet está assim: abrir SOS" fundo={colors.emergency} onPress={() => router.push('/sos')} />
      <BotaoPrimario titulo="Primeiros socorros" claro onPress={abrirSocorros} />
      <PetsSensiveis r={r} />
    </>
  );
}

function Chuva({ r }: { r: Resumo }) {
  return (
    <>
      <Destaque rotulo="Chuva forte ou trovoada" valor={quandoChove(r.chuvaEm ?? 0)} />
      <SecaoRotulo texto="Prepare a casa" />
      <Lista>
        <Linha titulo="Feche janelas e portão" sub="Com medo, o pet pode fugir" icone="casa" tom="azul" />
        <Linha titulo="Monte um cantinho calmo" sub="Com a cama e o brinquedo favorito" icone="cama" tom="azul" />
        <Linha titulo="Confira a plaquinha da coleira" sub="Se fugir, é mais fácil voltar para casa" icone="qr" tom="azul" />
      </Lista>
      <SecaoRotulo texto="Depois da chuva" />
      <Text style={estilos.texto}>Seque bem as patas e evite que o pet beba ou pise em água de enchente.</Text>
      <BotaoPrimario titulo="Ver dicas para acalmar" onPress={() => router.push('/cuidados/fogos')} />
    </>
  );
}

function Frio({ r }: { r: Resumo }) {
  return (
    <>
      <Destaque rotulo="Mínima das próximas horas" valor={`${r.minima.t} °C`} sub={`Por volta das ${r.minima.hora}h`} />
      <SecaoRotulo texto="Para o pet dormir bem" />
      <Lista>
        <Linha titulo="Tire a caminha do chão" sub="Longe de porta e janela" icone="cama" tom="azul" />
        <Linha titulo="Deixe uma manta por perto" icone="coracao" tom="azul" />
        <Linha titulo="Passeie no horário mais quente" sub="No meio do dia" icone="sol" tom="atencao" />
      </Lista>
      <PetsSensiveis r={r} />
      <Aviso titulo="Tremendo ou encolhido?" sub="Aqueça com uma manta. Se não melhorar, fale com o veterinário." tom="azul" />
    </>
  );
}

function Bom({ r }: { r: Resumo }) {
  return (
    <>
      <Numero rotulo="Agora" valor={`${r.agora} °C`} fundo={colors.successSurface} cor={colors.successText} />
      <GraficoHoras resumo={r} />
      <Aviso titulo="Sem alerta de calor" sub="Leve água mesmo assim." tom="ok" />
      <BotaoPrimario titulo="Começar passeio" onPress={() => router.push('/passeios')} />
    </>
  );
}

/** Pets que sentem mais, com o motivo. */
function PetsSensiveis({ r }: { r: Resumo }) {
  const { pets } = usePets();
  if (!r.pets.length) return null;
  return (
    <>
      <SecaoRotulo texto="Cuidado maior com" />
      <Lista>
        {r.pets.map((p) => {
          const pet = pets.find((x) => x.id === p.id);
          const motivo = p.motivos.join(', ');
          return (
            <Linha
              key={p.id}
              titulo={p.nome}
              sub={motivo.charAt(0).toUpperCase() + motivo.slice(1)}
              esquerda={<AvatarPet especie={pet?.especie ?? 'cao'} foto={pet?.foto_url ?? null} size={44} />}
              direita={<Etiqueta texto="Atenção" tom="atencao" />}
            />
          );
        })}
      </Lista>
    </>
  );
}

function abrirSocorros() {
  router.push({ pathname: '/sos/primeiros-socorros', params: { situacao: 'golpe-de-calor' } });
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40, gap: 14 },
  carregando: { marginTop: 40 },
  numero: { borderRadius: 24, padding: 18, gap: 2 },
  numeroRotulo: { fontFamily: fontFamily.bold, fontSize: 14, lineHeight: 20 },
  numeroValor: { fontFamily: fontFamily.extraBold, fontSize: 36, lineHeight: 44, letterSpacing: -0.8, color: colors.black },
  numeroSub: { fontFamily: fontFamily.semiBold, fontSize: 14, lineHeight: 20 },
  texto: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 22, color: colors.textMuted },
  fonte: { minHeight: 44, justifyContent: 'center' },
  fonteTexto: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center', textDecorationLine: 'underline' },
});
