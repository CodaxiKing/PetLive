import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Alert, AppState, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../src/auth/AuthProvider';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { Apoio, Aviso, Etiqueta, Linha, Lista, Numeros, SecaoRotulo, PILULA } from '../../src/components/Design';
import { HeroiOnda } from '../../src/components/HeroiOnda';
import { Interruptor } from '../../src/components/Interruptor';
import { pedirPermissao } from '../../src/notificacoes/notificacoes';
import { usePets } from '../../src/pets/PetsProvider';
import { gravadorPasseioLocal } from '../../src/passeios/sessaoLocal';
import { gpsPasseio } from '../../src/passeios/gps';
import { gpsSegundoPlano, passeioSegundoPlanoDisponivel } from '../../src/passeios/segundoPlano';
import { MapaPasseio } from '../../src/passeios/MapaPasseio';
import { duracaoPasseio } from '../../src/passeios/passeio';
import { apagarPasseiosNuvem, limparControlePasseios, sincronizadorPasseios } from '../../src/passeios/nuvem';
import { colors } from '../../src/theme/colors';
import { spacing } from '../../src/theme/tokens';
import { typography } from '../../src/theme/typography';

const SAIU_DO_APP = 'O app saiu do primeiro plano. Retome o passeio para voltar a gravar.';

export default function Passeios() {
  const { user, carregando } = useAuth();
  if (carregando) return <ActivityIndicator accessibilityLabel="Carregando sua conta" />;
  if (!user) return <Text>Entre na sua conta para gravar passeios.</Text>;
  return <GravarPasseio key={user.id} tutorId={user.id} />;
}

function GravarPasseio({ tutorId }: { tutorId: string }) {
  const insets = useSafeAreaInsets();
  const { pets, petAtivo, carregando: carregandoPets } = usePets();
  const meusPets = pets.filter((p) => p.tutor_id === tutorId && !p.em_memoria && p.ativo);
  const [petId, setPetId] = useState<string | null>(null);
  const pet = meusPets.find((p) => p.id === (petId ?? petAtivo?.id)) ?? meusPets[0];
  const [gravador] = useState(() => gravadorPasseioLocal(tutorId));
  const [segundoPlano, setSegundoPlano] = useState(() => gravador.permiteSegundoPlano());
  const estado = useSyncExternalStore(gravador.assinar, gravador.snapshot, gravador.snapshot);
  const [agora, setAgora] = useState(Date.now);
  const atual = estado.passeios.find((p) => p.status !== 'concluido');
  const ultimo = atual ?? estado.passeios.at(-1);
  const podeRetomar = atual && meusPets.some((p) => p.id === atual.petId);
  const vivo = useRef(false);

  useEffect(() => { vivo.current = true; void gravador.carregar(); return () => { vivo.current = false; }; }, [gravador]);
  useFocusEffect(useCallback(() => {
    const assinatura = AppState.addEventListener('change', (proximo) => {
      // Enquanto liga o GPS, a troca vem do próprio pedido de permissão; ligarPasseio confere no fim.
      if (proximo !== 'active' && !gravador.permiteSegundoPlano() && !gravador.snapshot().ocupado) void gravador.pausar(SAIU_DO_APP);
    });
    const relogio = setInterval(() => setAgora(Date.now()), 1000);
    const checkpoint = setInterval(() => { void gravador.checkpoint(); }, 10000);
    return () => {
      assinatura.remove(); clearInterval(relogio); clearInterval(checkpoint);
      void gravador.pausar('Você saiu da tela. O passeio foi pausado.');
    };
  }, [gravador]));

  /** Inicia ou retoma; se a pessoa saiu do app enquanto o GPS ligava, pausa. */
  async function ligarPasseio(ligar: () => Promise<boolean>) {
    if (await ligar() && AppState.currentState !== 'active' && !gravador.permiteSegundoPlano()) await gravador.pausar(SAIU_DO_APP);
  }

  function escolherSegundoPlano(ativar: boolean) {
    const aplicar = () => {
      if (gravador.configurarGps(ativar ? gpsSegundoPlano : gpsPasseio, ativar)) setSegundoPlano(ativar);
    };
    if (!ativar) { aplicar(); return; }
    Alert.alert('Gravar com a tela apagada?', 'Durante o passeio, o PetLive usará sua localização precisa mesmo em segundo plano. O sistema mostrará um indicador de localização ou aviso permanente. Ao iniciar, autorize a localização em segundo plano nas configurações do aparelho. O trajeto fica neste aparelho; o envio à nuvem continua opcional. Pausar ou sair desta tela encerra a gravação.', [
      { text: 'Agora não', style: 'cancel' }, { text: 'Ativar', onPress: () => {
        aplicar();
        // Sem essa permissão o Android 13+ esconde o aviso de passeio em andamento. Recusar não impede gravar.
        if (Platform.OS === 'android') void pedirPermissao().catch(() => undefined);
      } },
    ]);
  }

  function finalizar() {
    Alert.alert('Revisar passeio?', 'A gravação será pausada para você conferir o resumo, escolher uma foto e salvar.', [
      { text: 'Continuar passeio', style: 'cancel' },
      { text: 'Revisar', onPress: async () => {
        if (!atual) return;
        await gravador.pausar('Confira o resumo antes de salvar o passeio.');
        if (vivo.current) router.push({ pathname: '/passeios/resumo', params: { id: atual.id } });
      } },
    ]);
  }

  const travado = estado.ocupado || atual?.status === 'gravando';

  return <View style={s.tela}>
    <HeroiOnda icone="passeio" titulo="Passeios" subtitulo={ultimo?.nomePet ?? pet?.nome ?? 'Com GPS'} />
    <ScrollView style={s.tela} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: insets.bottom + spacing.xl, gap: 12 }}>
    {estado.erro ? <Aviso titulo="Algo não saiu como esperado" sub={estado.erro} tom="perigo" /> : null}
    {estado.carregando ? <>
      <ActivityIndicator accessibilityLabel="Carregando passeios salvos" />
      {estado.erro ? <BotaoPrimario titulo="Tentar carregar novamente" onPress={() => { void gravador.carregar(); }} /> : null}
    </> : <>
      {estado.aviso ? <Aviso titulo={estado.aviso} tom="azul" /> : null}
      {ultimo ? <View style={s.card}>
        <View style={s.topoCard}>
          <Text accessibilityRole="header" style={s.titulo}>{ultimo.nomePet}</Text>
          <Etiqueta
            texto={ultimo.status === 'gravando' ? 'Gravando' : ultimo.status === 'pausado' ? 'Pausado' : 'Último passeio'}
            tom={ultimo.status === 'gravando' ? 'ok' : ultimo.status === 'pausado' ? 'atencao' : 'neutro'}
          />
        </View>
        <Numeros itens={[
          { rotulo: 'Tempo', valor: `${Math.floor(duracaoPasseio(ultimo, agora) / 60000)} min` },
          { rotulo: 'Distância', valor: `${(ultimo.distanciaM / 1000).toFixed(2).replace('.', ',')} km`, sub: `${ultimo.pontos.length} pontos GPS` },
        ]} />
        {!ultimo.pontos.length ? <Text style={s.texto}>{ultimo.status === 'gravando' ? 'Aguardando GPS com precisão de até 35 m. Vá para um local aberto.' : 'Nenhum ponto GPS foi registrado.'}</Text> : null}
        <MapaPasseio pontos={ultimo.pontos} aoVivo={ultimo.status === 'gravando'} />
      </View> : null}
      {atual ? <>
        {atual.status === 'gravando'
          ? <BotaoPrimario titulo="Pausar passeio" carregando={estado.ocupado} onPress={() => { void gravador.pausar(); }} />
          : <BotaoPrimario titulo="Retomar passeio" desabilitado={!podeRetomar || carregandoPets} carregando={estado.ocupado} onPress={() => { void ligarPasseio(() => gravador.retomar()); }} />}
        {!podeRetomar && !carregandoPets ? <Text style={s.texto}>Este pet não está ativo nesta conta. Você ainda pode finalizar o passeio salvo.</Text> : null}
        <Lista>
          <Linha titulo="Encerrar e revisar passeio" sub="Confira o resumo, escolha uma foto e salve" icone="check" tom="ok" onPress={estado.ocupado ? undefined : finalizar} />
          {estado.erro ? <Linha titulo="Tentar salvar os dados novamente" icone="alerta" tom="atencao" onPress={estado.ocupado ? undefined : () => { void gravador.pausar(); }} /> : null}
        </Lista>
      </> : carregandoPets ? <ActivityIndicator accessibilityLabel="Carregando pets" /> : meusPets.length ? <>
        <SecaoRotulo texto="Quem vai passear?" />
        <View style={s.opcoes}>{meusPets.map((p) => <Pressable key={p.id} accessibilityRole="radio" accessibilityState={{ checked: pet?.id === p.id, disabled: estado.ocupado }} disabled={estado.ocupado} onPress={() => setPetId(p.id)} style={[s.opcao, pet?.id === p.id && s.selecionado]}><Text style={[s.opcaoTexto, pet?.id === p.id && s.opcaoTextoAtivo]}>{p.nome}</Text></Pressable>)}</View>
        <BotaoPrimario titulo="Iniciar passeio" carregando={estado.ocupado} onPress={() => { if (pet) void ligarPasseio(() => gravador.iniciar(pet)); }} />
      </> : <BotaoPrimario titulo="Cadastrar um pet" onPress={() => router.push('/pet/novo')} />}

      <Lista>
        <Linha titulo="Histórico e meta semanal" icone="relogio" tom="azul" onPress={() => router.push('/passeios/historico')} />
        {passeioSegundoPlanoDisponivel() ? (
          <Linha
            titulo="Gravar com a tela apagada"
            sub="Opcional. Pause para alterar."
            icone="mira"
            tom="neutro"
            direita={<Interruptor ligado={segundoPlano} rotulo="Gravar passeio com a tela apagada" desabilitado={estado.carregando || estado.ocupado || atual?.status === 'gravando'} onToggle={() => escolherSegundoPlano(!segundoPlano)} />}
          />
        ) : null}
      </Lista>
      <Apoio texto={segundoPlano ? 'O passeio continua ao apagar a tela ou colocar o app em segundo plano. Sair desta tela, pausar ou finalizar encerra a gravação. Se o sistema encerrar o app, retome o passeio manualmente; o último registro fica salvo.' : 'Mantenha esta tela aberta: sair do app ou apagar a tela pausa a gravação. Grave sem internet; fotos ficam só neste aparelho.'} />

      <SecaoRotulo texto="Seus passeios na nuvem" />
      <Lista>
        <Linha titulo="Sincronizar trajetos e anotações" sub="Envia para a sua conta privada ou recupera de outro aparelho" icone="compartilhar" tom="azul" onPress={travado ? undefined : () => { void gravador.sincronizar(sincronizadorPasseios(tutorId)); }} direita={estado.ocupado ? <ActivityIndicator color={colors.primaryDeep} /> : undefined} />
        {estado.passeios.length > 0 ? <Linha titulo="Apagar passeios deste aparelho" sub="A cópia na nuvem volta ao sincronizar" icone="alerta" tom="perigo" onPress={travado ? undefined : () => Alert.alert('Apagar passeios deste aparelho?', 'Apaga os registros, fotos e anotações guardados pelo app nesta conta, incluindo o passeio pausado. Esta ação não pode ser desfeita.', [
          { text: 'Cancelar', style: 'cancel' }, { text: 'Apagar passeios', style: 'destructive', onPress: () => { void gravador.apagar(() => limparControlePasseios(tutorId)); } },
        ])} /> : null}
        <Linha titulo="Apagar passeios locais e da nuvem" sub="Requer internet e não pode ser desfeito" icone="alerta" tom="perigo" onPress={travado ? undefined : () => Alert.alert('Apagar passeios locais e da nuvem?', 'Remove os trajetos e anotações desta conta na nuvem e neste aparelho, incluindo suas fotos locais. Requer internet e não pode ser desfeito. Outros aparelhos podem manter cópias offline; apague-as também para evitar reenvio.', [
          { text: 'Cancelar', style: 'cancel' }, { text: 'Apagar tudo', style: 'destructive', onPress: () => { void gravador.apagar(() => apagarPasseiosNuvem(tutorId)); } },
        ])} />
      </Lista>
      <Apoio texto="Pause antes de sincronizar. Fotos não são enviadas. Após oito horas sem atualização, passeios pausados na nuvem são encerrados no último registro, sem somar a espera." />
    </>}
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  texto: { ...typography.small, color: colors.textMuted },
  titulo: { fontFamily: typography.h3.fontFamily, fontSize: 18, color: colors.black, flex: 1 },
  // Sem fundo: os números já vêm em cartões brancos.
  card: { gap: 12 },
  topoCard: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  opcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  opcao: PILULA.base,
  selecionado: PILULA.ativa,
  opcaoTexto: PILULA.texto,
  opcaoTextoAtivo: PILULA.textoAtivo,
});
