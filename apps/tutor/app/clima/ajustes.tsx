import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '../../src/auth/AuthProvider';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { Apoio, Aviso, Linha, Lista, Pilulas, SecaoRotulo } from '../../src/components/Design';
import { HeroiOnda } from '../../src/components/HeroiOnda';
import type { NomeIcone } from '../../src/components/Icone';
import { Interruptor } from '../../src/components/Interruptor';
import { carregarPrefsClima, desligarClima, salvarPrefsClima, usarLocalizacaoDoCelular, type PrefsClima } from '../../src/clima/clima';
import { EscolherRegiao } from '../../src/clima/EscolherRegiao';
import { textoDeErro } from '../../src/lib/erros';
import { AvatarPet } from '../../src/pets/AvatarPet';
import { usePets } from '../../src/pets/PetsProvider';
import { colors } from '../../src/theme/colors';

const TIPOS: { chave: 'calor' | 'extremo' | 'chuva' | 'frio'; titulo: string; sub: string; icone: NomeIcone; tom: 'atencao' | 'perigo' | 'azul' | 'roxo' }[] = [
  { chave: 'calor', titulo: 'Calor forte', sub: 'De manhã, com os melhores horários', icone: 'sol', tom: 'atencao' },
  { chave: 'extremo', titulo: 'Calor extremo', sub: 'Na hora, quando o risco é alto', icone: 'alerta', tom: 'perigo' },
  { chave: 'chuva', titulo: 'Chuva forte e trovoada', sub: 'Até 2 horas antes', icone: 'gota', tom: 'azul' },
  { chave: 'frio', titulo: 'Frio', sub: 'No fim da tarde', icone: 'cama', tom: 'roxo' },
];

/** Alertas de clima (canvas "ClimaConfig"): o que avisar, onde e para quais pets. */
export default function AjustesClima() {
  const { user } = useAuth();
  const { pets } = usePets();
  const tutorId = user?.id;
  const [prefs, setPrefs] = useState<PrefsClima | null | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [localizando, setLocalizando] = useState(false);
  const versao = useRef(0);

  const carregar = useCallback(() => {
    if (!tutorId) return;
    const token = ++versao.current;
    setErro(null);
    carregarPrefsClima(tutorId).then(
      (p) => { if (token === versao.current) setPrefs(p); },
      (e) => { if (token === versao.current) setErro(textoDeErro(e)); },
    );
  }, [tutorId]);
  useFocusEffect(useCallback(() => { carregar(); return () => { versao.current++; }; }, [carregar]));

  async function mudar(mudanca: Partial<PrefsClima>) {
    if (!prefs || salvando) return;
    const anterior = prefs, novo = { ...prefs, ...mudanca };
    setPrefs(novo);
    setSalvando(true);
    try {
      await salvarPrefsClima(novo);
    } catch (e) {
      setPrefs(anterior);
      Alert.alert('Não deu para salvar', textoDeErro(e));
    } finally {
      setSalvando(false);
    }
  }

  async function localizar() {
    if (localizando) return;
    setLocalizando(true);
    try {
      await usarLocalizacaoDoCelular();
      carregar();
    } catch (e) {
      Alert.alert('Não deu para usar a localização', textoDeErro(e));
    } finally {
      setLocalizando(false);
    }
  }

  function desligar() {
    Alert.alert('Desligar os alertas de clima?', 'Você deixa de receber os avisos e a sua região é apagada.', [
      { text: 'Voltar', style: 'cancel' },
      { text: 'Desligar', style: 'destructive', onPress: () => { desligarClima().then(() => setPrefs(null), (e) => Alert.alert('Não deu para desligar', textoDeErro(e))); } },
    ]);
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="sol" subtitulo="Você escolhe" titulo="Alertas de clima" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        {erro ? (
          <Aviso titulo="Não deu para carregar" sub={erro} acao="Tentar de novo" onAcao={carregar} />
        ) : prefs === undefined ? (
          <ActivityIndicator color={colors.primaryDeep} style={estilos.carregando} />
        ) : prefs === null ? (
          <EscolherRegiao onPronto={carregar} />
        ) : (
          <>
            <SecaoRotulo texto="Avisar sobre" />
            <Lista>
              {TIPOS.map((t) => (
                <Linha key={t.chave} titulo={t.titulo} sub={t.sub} icone={t.icone} tom={t.tom}
                  direita={<Interruptor ligado={prefs[t.chave]} rotulo={t.titulo} desabilitado={salvando} onToggle={() => { void mudar({ [t.chave]: !prefs[t.chave] }); }} />} />
              ))}
            </Lista>
            {prefs.calor ? (
              <>
                <Pilulas rotulo="Horário do aviso da manhã" opcoes={[{ valor: '6', texto: '6h' }, { valor: '7', texto: '7h' }, { valor: '8', texto: '8h' }]}
                  valor={String(prefs.hora_manha) as '6' | '7' | '8'} onMudar={(v) => { void mudar({ hora_manha: Number(v) as 6 | 7 | 8 }); }} />
                {prefs.hora_manha === 6 ? <Apoio texto="Com o Não perturbe ligado, o aviso das 6h espera até as 7h." /> : null}
              </>
            ) : null}

            <SecaoRotulo texto="Onde" />
            <Lista>
              <Linha titulo={prefs.nome} sub={prefs.origem === 'celular' ? 'Região do celular. Muda quando você abre o app em outro lugar.' : 'Cidade escolhida por você'} icone="local" tom="azul" />
              <Linha titulo={prefs.origem === 'celular' ? 'Atualizar minha região' : 'Usar minha localização'} icone="mira" tom="azul" onPress={() => { void localizar(); }}
                direita={localizando ? <ActivityIndicator size="small" color={colors.primaryDeep} /> : undefined} />
              <Linha titulo="Escolher uma cidade" icone="predio" tom="azul" onPress={() => router.push('/clima/cidade')} />
            </Lista>

            {pets.length ? (
              <>
                <SecaoRotulo texto="Para quais pets" />
                <Lista>
                  {pets.map((p) => {
                    const ligado = !prefs.pets_desligados.includes(p.id);
                    return (
                      <Linha key={p.id} titulo={p.nome} sub={p.raca} esquerda={<AvatarPet especie={p.especie} foto={p.foto_url} size={44} />}
                        direita={<Interruptor ligado={ligado} rotulo={`Alertas para ${p.nome}`} desabilitado={salvando}
                          onToggle={() => { void mudar({ pets_desligados: ligado ? [...prefs.pets_desligados, p.id] : prefs.pets_desligados.filter((x) => x !== p.id) }); }} />} />
                    );
                  })}
                </Lista>
              </>
            ) : null}

            <BotaoPrimario titulo="Ver o clima agora" onPress={() => router.replace('/clima')} />
            <BotaoPrimario titulo="Desligar e apagar minha região" claro onPress={desligar} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40, gap: 14 },
  carregando: { marginTop: 40 },
});
