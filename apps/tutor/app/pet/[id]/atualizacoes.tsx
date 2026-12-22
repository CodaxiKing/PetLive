import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../../src/auth/AuthProvider';
import { Aviso, Linha, Lista, SecaoRotulo, TextoFim } from '../../../src/components/Design';
import { HeroiOnda } from '../../../src/components/HeroiOnda';
import { Icone, type NomeIcone } from '../../../src/components/Icone';
import {
  agruparPorDia,
  carregarAtividades,
  carregarCuidadores,
  nomeAutor,
  ouvirAtividades,
  type Atividade,
  type Cuidadores,
  type TipoAtividade,
} from '../../../src/guarda/guarda';
import { mensagemDeErro } from '../../../src/lib/cacheOffline';
import { doPet } from '../../../src/pets/artigo';
import { usePets } from '../../../src/pets/PetsProvider';
import { colors } from '../../../src/theme/colors';
import { fontFamily } from '../../../src/theme/typography';
import { textoDeErro } from '../../../src/lib/erros';

// Saúde em rosa (prototipo/paleta.json).
const VISUAL: Record<TipoAtividade, NomeIcone> = {
  vacina: 'vacina',
  vermifugo: 'capsula',
  peso: 'balanca',
  consulta: 'cruz',
  remedio: 'capsula',
  dose: 'check',
  diario: 'diario',
};

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/** Atualizações do pet (protótipo GuardaAtividade, tela 104): quem fez cada registro, na hora. */
export default function AtualizacoesPet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { pets } = usePets();
  const pet = pets.find((p) => p.id === id);
  const [itens, setItens] = useState<Atividade[] | null>(null);
  const [cuidadores, setCuidadores] = useState<Cuidadores | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      Promise.all([carregarAtividades(id), carregarCuidadores(id)]).then(
        ([lista, quem]) => {
          setItens(lista);
          setCuidadores(quem);
          setErro(null);
        },
        (e: unknown) => setErro(mensagemDeErro(textoDeErro(e))),
      );
    }, [id]),
  );

  useEffect(() => {
    if (!id) return;
    const parar = ouvirAtividades(id, (nova) => setItens((atual) => (atual?.some((a) => a.id === nova.id) ? atual : [nova, ...(atual ?? [])])));
    return parar;
  }, [id]);

  // A lista fica ouvindo o Realtime enquanto a tela está aberta.
  const aoVivo = itens !== null;
  const dono = pet ? doPet(pet) : 'do pet';
  const pessoas = cuidadores ? [cuidadores.titular, ...cuidadores.pessoas] : [];

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="sino" subtitulo="Guarda compartilhada" titulo={`Atualizações ${dono}`} />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        {aoVivo ? <Aviso tom="ok" titulo="Atualizado agora" sub={pessoas.length > 1 ? `Registros de ${pessoas.map((p) => (p.voce ? 'você' : p.nome)).join(' e ')}` : null} /> : null}

        {erro ? <Text style={estilos.erro} accessibilityRole="alert">{erro}</Text> : null}
        {!itens && !erro ? <ActivityIndicator color={colors.primaryDeep} style={estilos.carregando} /> : null}
        {itens && itens.length === 0 ? (
          <Text style={estilos.vazio}>Nada registrado nos últimos 30 dias. Vacinas, doses, peso e consultas aparecem aqui com o nome de quem registrou.</Text>
        ) : null}

        {agruparPorDia(itens ?? []).map((grupo) => (
          <View key={grupo.dia} style={estilos.grupo}>
            <SecaoRotulo texto={grupo.dia} />
            <Lista>
              {grupo.itens.map((a) => {
                const autor = nomeAutor(a.autor_id, user?.id, cuidadores);
                return (
                  <Linha
                    key={a.id}
                    titulo={autor}
                    sub={a.resumo}
                    linhasSub={3}
                    direita={<TextoFim texto={hora(a.criado_em)} />}
                    esquerda={
                      <View>
                        <View style={estilos.inicial}>
                          <Text style={estilos.inicialTexto}>{autor.charAt(0).toUpperCase()}</Text>
                        </View>
                        <View style={estilos.selo}>
                          <Icone nome={VISUAL[a.tipo]} size={11} cor={colors.healthText} espessura={2.6} />
                        </View>
                      </View>
                    }
                  />
                );
              })}
            </Lista>
          </View>
        ))}

        <Lista style={estilos.quemCuida}>
          <Linha
            icone="pessoas"
            titulo={`Quem cuida ${dono}`}
            sub={pessoas.map((p) => (p === cuidadores?.titular ? `${p.voce ? 'Você' : p.nome} (titular)` : p.voce ? 'Você' : p.nome)).join(' e ')}
            onPress={() => router.push('/guarda')}
          />
        </Lista>
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 12 },
  erro: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.danger },
  carregando: { marginTop: 24 },
  vazio: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19, color: colors.textMuted, backgroundColor: colors.surface, borderRadius: 24, padding: 16 },
  grupo: { gap: 12 },
  quemCuida: { marginTop: 8 },
  inicial: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primarySurface, alignItems: 'center', justifyContent: 'center' },
  inicialTexto: { fontFamily: fontFamily.extraBold, fontSize: 16, color: colors.black },
  selo: {
    position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.healthSurface, borderWidth: 2, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
});
