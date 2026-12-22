import { type ReactNode, useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CaretLeft } from 'phosphor-react-native/src/icons/CaretLeft';
import { voltarOuInicio } from '../lib/voltar';
import { colors } from '../theme/colors';
import { fontFamily } from '../theme/typography';
import { Surgir } from './Animacoes';
import { Icone, type NomeIcone } from './Icone';
import { OndaTopo, TEMAS_TOPO, type TemaTopo } from './OndaTopo';

type Props = {
  titulo: string;
  /** Linha pequena acima do título ("Conta", o nome do pet). */
  subtitulo?: string;
  /** Desenho do disco à direita, que diz de relance do que é a tela. */
  icone?: NomeIcone;
  /** Cor com significado: vermelho na emergência, lilás no Premium e no memorial. */
  tema?: TemaTopo;
  /** Esconde o botão de voltar (ex.: primeiro acesso, sem tela anterior). */
  semVoltar?: boolean;
  /** Ação do voltar, quando não é só voltar à tela anterior. */
  onVoltar?: () => void;
  /** Selo verde sob o título (ex.: "Funciona sem internet"). */
  selo?: string;
  /** Ação em texto no canto ("Filtros"). */
  acao?: string;
  onAcao?: () => void;
  /** Botão próprio no canto, no lugar do disco (ex.: o "+" dos lembretes). */
  direita?: ReactNode;
  /** Figura no lugar do ícone (ex.: a foto do pet). */
  figura?: ReactNode;
  /** Conteúdo abaixo da linha do título (ex.: "Para o Rex"). */
  children?: ReactNode;
};

/** Abaixo desta altura de janela (celular pequeno) o topo fica numa linha só. */
const ALTURA_COMPACTA = 680;

function useTecladoAberto(): boolean {
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    const abriu = Keyboard.addListener('keyboardDidShow', () => setAberto(true));
    const fechou = Keyboard.addListener('keyboardDidHide', () => setAberto(false));
    return () => {
      abriu.remove();
      fechou.remove();
    };
  }, []);
  return aberto;
}

/**
 * Topo das telas empilhadas: faixa colorida com as ondas do logo, o voltar
 * redondo, o título grande e um disco com o ícone da tela. Com o teclado
 * aberto ou num celular pequeno ele encolhe para uma linha, e o formulário
 * fica com o espaço.
 */
export function HeroiOnda({
  titulo,
  subtitulo,
  icone,
  tema = 'azul',
  semVoltar,
  onVoltar = voltarOuInicio,
  selo,
  acao,
  onAcao,
  direita,
  figura,
  children,
}: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const focada = useIsFocused();
  const teclado = useTecladoAberto();
  const compacto = teclado || height < ALTURA_COMPACTA;
  const cores = TEMAS_TOPO[tema];

  const voltar = semVoltar ? null : (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Voltar"
      hitSlop={12}
      onPress={onVoltar}
      style={({ pressed }) => [estilos.voltar, pressed && { opacity: 0.6 }]}
    >
      <CaretLeft size={22} color={colors.black} weight="bold" />
    </Pressable>
  );

  const canto =
    direita ??
    (acao ? (
      <Pressable accessibilityRole="button" hitSlop={8} onPress={onAcao} style={({ pressed }) => [estilos.acao, pressed && { opacity: 0.6 }]}>
        <Text style={estilos.acaoTexto}>{acao}</Text>
      </Pressable>
    ) : null);

  return (
    <View style={[estilos.heroi, { paddingTop: Math.max(insets.top, 40) + 8 }, compacto && estilos.heroiCompacto]}>
      {/* No vermelho, o relógio e a bateria do aparelho ficam brancos. */}
      {tema === 'sos' && focada ? <StatusBar style="light" /> : null}
      <OndaTopo tema={tema} />
      <Surgir style={estilos.linha}>
        <View style={[estilos.coluna, compacto && estilos.colunaCompacta]}>
          {voltar}
          <View style={compacto ? estilos.flex : null}>
            {subtitulo ? (
              <Text style={[estilos.subtitulo, { color: cores.apoio }]} numberOfLines={1}>
                {subtitulo}
              </Text>
            ) : null}
            {titulo ? (
              <Text
                style={[estilos.titulo, compacto && estilos.tituloCompacto, { color: cores.titulo }]}
                numberOfLines={compacto ? 2 : 4}
                accessibilityRole="header"
              >
                {titulo}
              </Text>
            ) : null}
            {selo && !compacto ? <Text style={estilos.selo}>{selo}</Text> : null}
          </View>
        </View>
        {canto ? (
          <View style={compacto ? null : estilos.canto}>{canto}</View>
        ) : compacto ? null : (
          (figura ??
          (icone ? (
            <View style={[estilos.disco, { backgroundColor: cores.disco }]} aria-hidden>
              <Icone nome={icone} size={42} cor={cores.icone} espessura={2.4} />
            </View>
          ) : null))
        )}
      </Surgir>
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  heroi: { flexShrink: 0, overflow: 'hidden', paddingHorizontal: 20, paddingBottom: 54 },
  heroiCompacto: { paddingBottom: 44 },
  flex: { flex: 1, minWidth: 0 },
  linha: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  coluna: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: 12 },
  colunaCompacta: { flexDirection: 'row', alignItems: 'center' },
  voltar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  canto: { alignSelf: 'flex-start' },
  acao: { height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.white, justifyContent: 'center' },
  acaoTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  subtitulo: { fontFamily: fontFamily.bold, fontSize: 14, lineHeight: 20 },
  titulo: { fontFamily: fontFamily.extraBold, fontSize: 27, lineHeight: 32, letterSpacing: -0.5 },
  tituloCompacto: { fontSize: 22, lineHeight: 27 },
  disco: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  selo: {
    alignSelf: 'flex-start',
    marginTop: 8,
    fontFamily: fontFamily.bold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.successText,
    backgroundColor: colors.successSurface,
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});
