import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { CheckSquare } from 'phosphor-react-native/src/icons/CheckSquare';
import { Square } from 'phosphor-react-native/src/icons/Square';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { HeroiOnda } from '../../src/components/HeroiOnda';
import { PACOTE_EMBUTIDO, textoRevisao } from '../../src/sos/conteudo';
import { usePacoteEmergencia } from '../../src/sos/pacote';
import { AVISO_TRIAGEM, ORIENTACAO, avaliarTriagem, sinaisDaEspecie, type Urgencia } from '../../src/sos/triagem';
import { estaOffline } from '../../src/lib/cacheOffline';
import { registrarEvento } from '../../src/lib/eventos';
import { colors } from '../../src/theme/colors';
import { fontFamily } from '../../src/theme/typography';

const GRUPOS: { urgencia: Urgencia; titulo: string }[] = [
  { urgencia: 'agora', titulo: 'Sinais de emergência' },
  { urgencia: 'hoje', titulo: 'Precisa de atenção' },
  { urgencia: 'observar', titulo: 'Sinais leves' },
];

const COR: Record<Urgencia, { fundo: string; texto: string }> = {
  agora: { fundo: colors.dangerSurface, texto: colors.danger },
  hoje: { fundo: colors.warningSurface, texto: colors.warningText },
  observar: { fundo: colors.primarySurface, texto: colors.primaryDeep },
};

const ESPECIES: { valor: 'cao' | 'gato' | null; rotulo: string }[] = [
  { valor: 'cao', rotulo: 'Cão' },
  { valor: 'gato', rotulo: 'Gato' },
  { valor: null, rotulo: 'Não sei' },
];

/**
 * Triagem orientativa (board "SOS: triagem orientativa, sem diagnóstico,
 * revisada por veterinário"). O tutor marca o que vê; o app mostra com que
 * pressa procurar atendimento e o atalho de primeiros socorros. Funciona
 * sem internet.
 */
export default function Triagem() {
  const pacote = usePacoteEmergencia();
  const sinais = useMemo(() => pacote.triagem ?? PACOTE_EMBUTIDO.triagem ?? [], [pacote.triagem]);
  const [especie, setEspecie] = useState<'cao' | 'gato' | null>('cao');
  const [marcados, setMarcados] = useState<string[]>([]);

  useEffect(() => {
    registrarEvento('guia_aberto', { guia: 'triagem', offline: estaOffline() });
  }, []);

  const visiveis = useMemo(() => sinaisDaEspecie(sinais, especie), [sinais, especie]);
  const resultado = useMemo(() => avaliarTriagem(visiveis, marcados), [visiveis, marcados]);

  const alternar = (id: string) => setMarcados((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  const nomeSituacao = (id: string) => pacote.primeirosSocorros.find((s) => s.id === id)?.titulo;

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="tarefas" tema="sos" titulo="Ele precisa de clínica?" subtitulo="Marque o que você está vendo" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <View style={estilos.pills} accessibilityRole="radiogroup">
          {ESPECIES.map((e) => (
            <Pressable key={e.rotulo} accessibilityRole="radio" accessibilityState={{ checked: especie === e.valor }} onPress={() => setEspecie(e.valor)} style={[estilos.pill, especie === e.valor && estilos.pillAtiva]}>
              <Text style={[estilos.pillTexto, especie === e.valor && estilos.pillTextoAtivo]}>{e.rotulo}</Text>
            </Pressable>
          ))}
        </View>

        {resultado ? (
          <View style={[estilos.resultado, { backgroundColor: COR[resultado.urgencia].fundo }]} accessibilityLiveRegion="polite">
            <Text style={[estilos.resultadoTitulo, { color: COR[resultado.urgencia].texto }]}>{ORIENTACAO[resultado.urgencia].titulo}</Text>
            <Text style={estilos.resultadoTexto}>{ORIENTACAO[resultado.urgencia].texto}</Text>
            {resultado.urgencia === 'agora' ? (
              <BotaoPrimario titulo="Achar clínica 24 h e ligar" fundo={colors.danger} onPress={() => router.navigate('/sos')} />
            ) : (
              <BotaoPrimario titulo="Ver clínicas e meu veterinário" claro onPress={() => router.navigate('/sos')} />
            )}
            {resultado.situacoes.map((id) => {
              const titulo = nomeSituacao(id);
              return titulo ? (
                <Pressable key={id} accessibilityRole="button" onPress={() => router.push({ pathname: '/sos/primeiros-socorros', params: { situacao: id } })} style={estilos.atalho} hitSlop={6}>
                  <Text style={estilos.atalhoTexto}>Enquanto isso: primeiros socorros para {titulo.toLocaleLowerCase('pt-BR')}</Text>
                </Pressable>
              ) : null;
            })}
            {marcados.includes('toxico') ? (
              <Pressable accessibilityRole="button" onPress={() => router.push('/sos/intoxicacao')} style={estilos.atalho} hitSlop={6}>
                <Text style={estilos.atalhoTexto}>Enquanto isso: o que fazer em intoxicação</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <Text style={estilos.dica}>Marque tudo o que está acontecendo. Se ele não está respirando bem ou não responde, não espere: vá à clínica.</Text>
        )}

        {GRUPOS.map((g) => {
          const lista = visiveis.filter((s) => s.urgencia === g.urgencia);
          if (lista.length === 0) return null;
          return (
            <View key={g.urgencia} style={estilos.bloco}>
              <Text style={[estilos.secao, { color: COR[g.urgencia].texto }]}>{g.titulo}</Text>
              {lista.map((s, i) => {
                const marcado = marcados.includes(s.id);
                return (
                  <Pressable key={s.id} accessibilityRole="checkbox" accessibilityState={{ checked: marcado }} onPress={() => alternar(s.id)} style={[estilos.sinal, i > 0 && estilos.divisoria]}>
                    {marcado ? <CheckSquare size={24} weight="fill" color={COR[g.urgencia].texto} /> : <Square size={24} color={colors.textMuted} />}
                    <Text style={estilos.sinalTexto}>{s.texto}</Text>
                  </Pressable>
                );
              })}
            </View>
          );
        })}

        {marcados.length ? (
          <Pressable accessibilityRole="button" onPress={() => setMarcados([])} style={estilos.limpar} hitSlop={8}>
            <Text style={estilos.limparTexto}>Desmarcar tudo</Text>
          </Pressable>
        ) : null}
        <Text style={estilos.aviso}>{AVISO_TRIAGEM}</Text>
        <Text style={estilos.aviso}>{textoRevisao(pacote)}</Text>
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  pills: { flexDirection: 'row', gap: 8 },
  pill: { minHeight: 40, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 16, backgroundColor: colors.white },
  pillAtiva: { backgroundColor: colors.black, borderColor: colors.black },
  pillTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black },
  pillTextoAtivo: { color: colors.white },
  dica: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.text, backgroundColor: colors.surface, borderRadius: 24, padding: 16 },
  resultado: { borderRadius: 24, padding: 18, gap: 10 },
  resultadoTitulo: { fontFamily: fontFamily.bold, fontSize: 19, lineHeight: 24 },
  resultadoTexto: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.text },
  atalho: { minHeight: 36, justifyContent: 'center' },
  atalhoTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black, textDecorationLine: 'underline' },
  bloco: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 10 },
  secao: { fontFamily: fontFamily.bold, fontSize: 15, paddingVertical: 6 },
  sinal: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 48 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  sinalTexto: { flex: 1, fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, color: colors.black },
  limpar: { alignItems: 'center', minHeight: 40, justifyContent: 'center' },
  limparTexto: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.textMuted },
  aviso: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
});
