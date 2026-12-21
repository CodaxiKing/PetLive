import { Children, Fragment, isValidElement, useId, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '../theme/colors';
import { fontFamily } from '../theme/typography';
import { Tocavel } from './Animacoes';
import { BotaoPrimario } from './BotaoPrimario';
import { Icone, type NomeIcone } from './Icone';

/**
 * Kit do redesenho (canvas "Redesenho do app PetLive"): blocos de lista,
 * etiquetas, pílulas, aviso, destaque, números e rodapé fixo. A regra do
 * canvas é uma ação escura por tela, no máximo três blocos antes de rolar e
 * cor só quando ela quer dizer algo (os tons abaixo).
 */

/** Tons com significado: fundo e texto de cada um. */
export const TONS = {
  saude: { fundo: colors.healthSurface, texto: colors.healthText },
  dia: { fundo: colors.successSurface, texto: colors.successText },
  azul: { fundo: colors.primarySurface, texto: colors.primaryDeep },
  roxo: { fundo: colors.premiumSurface, texto: colors.premiumText },
  atencao: { fundo: colors.warningSurface, texto: colors.warningText },
  ok: { fundo: colors.successSurface, texto: colors.successText },
  perigo: { fundo: colors.dangerSurface, texto: colors.emergency },
  neutro: { fundo: colors.background, texto: colors.textMuted },
} as const;

export type Tom = keyof typeof TONS;

/**
 * Topo azul da marca (Início e Pet): degradê nos tons do logo, uma pata
 * grande e suave à direita e duas ondas na base que se fundem com o fundo
 * da tela, como as do ícone do app.
 */
export function HeroiMarca({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const id = useId().replace(/:/g, '');
  const [tam, setTam] = useState({ l: 0, a: 0 });
  const { l, a } = tam;

  return (
    <View
      style={[estilos.heroi, style]}
      onLayout={(e) => setTam({ l: e.nativeEvent.layout.width, a: e.nativeEvent.layout.height })}
    >
      {l > 0 ? (
        <Svg width={l} height={a} style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
          <Defs>
            <LinearGradient id={`g${id}`} x1="0.2" y1="0" x2="0.8" y2="1">
              <Stop offset="0" stopColor="#B9E3FC" />
              <Stop offset="0.5" stopColor="#8FD0F8" />
              <Stop offset="1" stopColor="#6CBFF3" />
            </LinearGradient>
            <RadialGradient id={`r${id}`} cx="0.12" cy="0" r="0.6">
              <Stop offset="0" stopColor="#DDF2FF" stopOpacity={1} />
              <Stop offset="1" stopColor="#DDF2FF" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={l} height={a} fill={`url(#g${id})`} />
          <Rect width={l} height={a} fill={`url(#r${id})`} />
          {/* Pata: 180 px a partir de 44 px do topo, saindo um pouco pela direita. */}
          <G transform={`translate(${l - 140} 44) scale(7.5)`}>
            <Ellipse cx={7} cy={8} rx={2} ry={2.6} fill={colors.white} fillOpacity={0.28} />
            <Ellipse cx={12} cy={5.6} rx={2} ry={2.6} fill={colors.white} fillOpacity={0.28} />
            <Ellipse cx={17} cy={8} rx={2} ry={2.6} fill={colors.white} fillOpacity={0.28} />
            <Ellipse cx={4} cy={13} rx={1.8} ry={2.3} fill={colors.white} fillOpacity={0.28} />
            <Path
              d="M12 11c-3.4 0-6 3.6-6 6.2 0 2 1.6 2.8 3.2 2.8 1.2 0 1.8-.6 2.8-.6s1.6.6 2.8.6c1.6 0 3.2-.8 3.2-2.8C18 14.6 15.4 11 12 11z"
              fill={colors.white}
              fillOpacity={0.28}
            />
          </G>
          <G transform={`translate(0 ${a - 40}) scale(${l / 390} 1)`}>
            <Path d="M0 22C70 6 150 8 220 20S340 30 390 10V40H0Z" fill={colors.white} fillOpacity={0.35} />
            <Path d="M0 30C60 18 130 18 200 28S330 38 390 22V40H0Z" fill={colors.background} />
          </G>
        </Svg>
      ) : null}
      {children}
    </View>
  );
}

/** Etiqueta curta de estado ("Em dia", "Atrasado"). */
export function Etiqueta({ texto, tom = 'neutro' }: { texto: string; tom?: Tom }) {
  return (
    <Text style={[estilos.etiqueta, { backgroundColor: TONS[tom].fundo, color: TONS[tom].texto }]} numberOfLines={1}>
      {texto}
    </Text>
  );
}

/** Rótulo de seção em caixa alta ("PARA O THOR"). */
export function SecaoRotulo({ texto }: { texto: string }) {
  return <Text style={estilos.secao} accessibilityRole="header">{texto.toUpperCase()}</Text>;
}

/** Ícone num quadrado de canto arredondado, com o fundo do tom. */
export function IconeTom({ nome, tom = 'azul', tamanho = 40 }: { nome: NomeIcone; tom?: Tom; tamanho?: number }) {
  return (
    <View style={[estilos.iconeTom, { width: tamanho, height: tamanho, borderRadius: tamanho * 0.3, backgroundColor: TONS[tom].fundo }]}>
      <Icone nome={nome} size={Math.round(tamanho / 2)} cor={TONS[tom].texto} />
    </View>
  );
}

/** Bloco branco que agrupa linhas, com divisória entre elas. */
export function Lista({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const itens = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[estilos.lista, style]}>
      {itens.map((item, i) => (
        <Fragment key={item.key ?? i}>
          {i > 0 ? <View style={estilos.divisoria} /> : null}
          {item}
        </Fragment>
      ))}
    </View>
  );
}

type PropsLinha = {
  titulo: string;
  sub?: string | null;
  icone?: NomeIcone;
  tom?: Tom;
  /** Círculo de marcar à esquerda: true feito, false a fazer. */
  marcado?: boolean;
  /** Conteúdo da direita; sem ele, uma seta quando a linha é tocável. */
  direita?: ReactNode;
  onPress?: () => void;
  rotuloAcessivel?: string;
  /** No lugar do ícone (ex.: a foto do pet). */
  esquerda?: ReactNode;
};

/** Linha de lista: ícone ou marcação, título, uma linha de apoio e o fim. */
export function Linha({ titulo, sub, icone, tom, marcado, direita, onPress, rotuloAcessivel, esquerda }: PropsLinha) {
  const conteudo = (
    <>
      {marcado === undefined ? null : (
        <View style={[estilos.marca, marcado && estilos.marcaFeita]}>
          {marcado ? <Icone nome="check" size={16} cor={colors.white} espessura={3} /> : null}
        </View>
      )}
      {esquerda ?? (icone ? <IconeTom nome={icone} tom={tom} /> : null)}
      <View style={estilos.flex}>
        <Text style={[estilos.linhaTitulo, marcado && estilos.linhaFeita]} numberOfLines={2}>{titulo}</Text>
        {sub ? <Text style={estilos.linhaSub} numberOfLines={2}>{sub}</Text> : null}
      </View>
      {direita ?? (onPress ? <Icone nome="seta" size={18} cor={colors.textMuted} /> : null)}
    </>
  );
  if (!onPress) return <View style={estilos.linha}>{conteudo}</View>;
  return (
    <Tocavel
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel ?? (sub ? `${titulo}. ${sub}` : titulo)}
      onPress={onPress}
      escala={0.98}
      style={estilos.linha}
    >
      {conteudo}
    </Tocavel>
  );
}

/** Texto à direita de uma linha ("17:00", "R$ 219"). */
export function TextoFim({ texto }: { texto: string }) {
  return <Text style={estilos.textoFim}>{texto}</Text>;
}

/** Botão pequeno escuro à direita de uma linha ("Feito"). */
export function BotaoLinha({ texto, onPress, desabilitado }: { texto: string; onPress: () => void; desabilitado?: boolean }) {
  return (
    <Tocavel
      accessibilityRole="button"
      accessibilityLabel={texto}
      disabled={desabilitado}
      onPress={onPress}
      style={[estilos.botaoLinha, desabilitado && { opacity: 0.5 }]}
    >
      <Text style={estilos.botaoLinhaTexto}>{texto}</Text>
    </Tocavel>
  );
}

/** Aviso colorido com uma ação opcional ("Vermífugo atrasado · Resolver"). */
export function Aviso({
  titulo,
  sub,
  tom = 'atencao',
  acao,
  onAcao,
}: {
  titulo: string;
  sub?: string | null;
  tom?: Tom;
  acao?: string;
  onAcao?: () => void;
}) {
  return (
    <View style={[estilos.aviso, { backgroundColor: TONS[tom].fundo }]}>
      <View style={estilos.flex}>
        <Text style={[estilos.avisoTitulo, { color: TONS[tom].texto }]}>{titulo}</Text>
        {sub ? <Text style={[estilos.avisoSub, { color: TONS[tom].texto }]}>{sub}</Text> : null}
      </View>
      {acao && onAcao ? <BotaoLinha texto={acao} onPress={onAcao} /> : null}
    </View>
  );
}

/** Número em destaque com rótulo, barra e apoio ("1.150 kcal por dia"). */
export function Destaque({
  valor,
  rotulo,
  sub,
  barra,
  etiqueta,
  escuro,
  onPress,
}: {
  valor: string;
  rotulo?: string;
  sub?: string | null;
  /** 0 a 100. */
  barra?: number;
  etiqueta?: { texto: string; tom: Tom };
  escuro?: boolean;
  onPress?: () => void;
}) {
  const corpo = (
    <>
      {rotulo ? <Text style={[estilos.destaqueRotulo, escuro && { color: colors.primary }]}>{rotulo.toUpperCase()}</Text> : null}
      <View style={estilos.destaqueLinha}>
        <Text style={[estilos.destaqueValor, escuro && { color: colors.white }]}>{valor}</Text>
        {etiqueta ? <Etiqueta texto={etiqueta.texto} tom={etiqueta.tom} /> : null}
      </View>
      {barra === undefined ? null : (
        <View style={[estilos.barra, escuro && { backgroundColor: '#26324A' }]}>
          <View
            style={[
              estilos.barraCheia,
              { width: `${Math.max(0, Math.min(100, barra))}%` },
              escuro && { backgroundColor: colors.primary },
            ]}
          />
        </View>
      )}
      {sub ? <Text style={[estilos.destaqueSub, escuro && { color: colors.borderStrong }]}>{sub}</Text> : null}
    </>
  );
  const estilo = [estilos.destaque, escuro && { backgroundColor: colors.black }];
  if (!onPress) return <View style={estilo}>{corpo}</View>;
  return (
    <Tocavel accessibilityRole="button" accessibilityLabel={`${rotulo ?? ''} ${valor}`.trim()} onPress={onPress} escala={0.98} style={estilo}>
      {corpo}
    </Tocavel>
  );
}

/** Grade 2×2 de números ("Peso 31,2 kg · Estável"). */
export function Numeros({
  itens,
}: {
  itens: { rotulo: string; valor: string; sub?: string | null; tom?: Tom; onPress?: () => void }[];
}) {
  return (
    <View style={estilos.numeros}>
      {itens.map((n) => {
        const corpo = (
          <>
            <Text style={estilos.numeroRotulo}>{n.rotulo}</Text>
            <Text style={estilos.numeroValor} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{n.valor}</Text>
            {n.sub ? <Text style={[estilos.numeroSub, n.tom && { color: TONS[n.tom].texto }]} numberOfLines={1}>{n.sub}</Text> : null}
          </>
        );
        return n.onPress ? (
          <Tocavel key={n.rotulo} accessibilityRole="button" accessibilityLabel={`${n.rotulo}: ${n.valor}`} onPress={n.onPress} style={estilos.numero}>
            {corpo}
          </Tocavel>
        ) : (
          <View key={n.rotulo} style={estilos.numero}>{corpo}</View>
        );
      })}
    </View>
  );
}

/** Escolha em pílulas; uma ou várias. */
export function Pilulas<T extends string>({
  rotulo,
  opcoes,
  valor,
  onMudar,
  colunas,
}: {
  rotulo?: string;
  opcoes: { valor: T; texto: string }[];
  /** Um valor (escolha única) ou uma lista (várias). */
  valor: T | T[] | null;
  onMudar: (v: T) => void;
  colunas?: number;
}) {
  const marcada = (v: T) => (Array.isArray(valor) ? valor.includes(v) : valor === v);
  return (
    <View style={estilos.pilulasBloco}>
      {rotulo ? <Text style={estilos.campoRotulo}>{rotulo}</Text> : null}
      <View style={estilos.pilulas}>
        {opcoes.map((o) => {
          const m = marcada(o.valor);
          return (
            <Tocavel
              key={o.valor}
              accessibilityRole="button"
              accessibilityState={{ selected: m }}
              accessibilityLabel={o.texto}
              onPress={() => onMudar(o.valor)}
              style={[
                estilos.pilula,
                m && estilos.pilulaMarcada,
                colunas ? { flexBasis: `${100 / colunas - 3}%`, flexGrow: 1 } : null,
              ]}
            >
              <Text style={[estilos.pilulaTexto, m && { color: colors.white }]} numberOfLines={1}>{o.texto}</Text>
            </Tocavel>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Barra fixa na base com a ação principal da tela (e uma secundária).
 * A tela precisa reservar `alturaRodape()` no fim da rolagem.
 */
export function RodapeFixo({
  titulo,
  onPress,
  carregando,
  desabilitado,
  fundo,
  secundario,
  onSecundario,
  nota,
}: {
  titulo: string;
  onPress: () => void;
  carregando?: boolean;
  desabilitado?: boolean;
  /** Vermelho nas ações de emergência, roxo no Premium. */
  fundo?: string;
  secundario?: string;
  onSecundario?: () => void;
  nota?: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[estilos.rodape, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
      <BotaoPrimario titulo={titulo} onPress={onPress} carregando={carregando} desabilitado={desabilitado} fundo={fundo} />
      {secundario && onSecundario ? <BotaoPrimario titulo={secundario} onPress={onSecundario} claro /> : null}
      {nota ? <Text style={estilos.rodapeNota}>{nota}</Text> : null}
    </View>
  );
}

/** Espaço a reservar no fim da rolagem de uma tela com RodapeFixo. */
export function alturaRodape(comSecundario = false): number {
  return comSecundario ? 190 : 124;
}

/** Texto de apoio de uma linha só, cinza. */
export function Apoio({ texto }: { texto: string }) {
  return <Text style={estilos.apoio}>{texto}</Text>;
}

const estilos = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  heroi: { overflow: 'hidden', paddingTop: 56, paddingHorizontal: 20, paddingBottom: 46 },
  etiqueta: {
    alignSelf: 'center',
    fontFamily: fontFamily.bold,
    fontSize: 12,
    lineHeight: 16,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  secao: { fontFamily: fontFamily.bold, fontSize: 13, letterSpacing: 0.3, color: colors.textMuted, marginTop: 6, marginLeft: 4 },
  iconeTom: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  lista: { backgroundColor: colors.surface, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 4 },
  divisoria: { height: 1, backgroundColor: colors.border },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 8 },
  marca: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marcaFeita: { backgroundColor: colors.successText, borderColor: colors.successText },
  linhaTitulo: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 20, color: colors.black },
  linhaFeita: { color: colors.textMuted, textDecorationLine: 'line-through' },
  linhaSub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 1 },
  textoFim: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.textMuted },
  botaoLinha: { height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: colors.black, justifyContent: 'center' },
  botaoLinhaTexto: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.white },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16 },
  avisoTitulo: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 20 },
  avisoSub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, marginTop: 2 },
  destaque: { backgroundColor: colors.surface, borderRadius: 24, padding: 18, gap: 10 },
  destaqueRotulo: { fontFamily: fontFamily.bold, fontSize: 12, color: colors.primaryDeep, letterSpacing: 0.3 },
  destaqueLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  destaqueValor: { flex: 1, fontFamily: fontFamily.extraBold, fontSize: 22, lineHeight: 28, color: colors.black },
  barra: { height: 10, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' },
  barraCheia: { height: 10, borderRadius: 5, backgroundColor: colors.black },
  destaqueSub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  numero: { flexBasis: '47%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 4 },
  numeroRotulo: { fontFamily: fontFamily.semiBold, fontSize: 12, color: colors.textMuted },
  numeroValor: { fontFamily: fontFamily.extraBold, fontSize: 20, color: colors.black },
  numeroSub: { fontFamily: fontFamily.semiBold, fontSize: 12, color: colors.textMuted },
  pilulasBloco: { gap: 8 },
  campoRotulo: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.textMuted },
  pilulas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pilula: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pilulaMarcada: { backgroundColor: colors.black, borderColor: colors.black },
  pilulaTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  rodape: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 14,
    paddingHorizontal: 20,
    gap: 8,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rodapeNota: { fontFamily: fontFamily.regular, fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  apoio: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21, color: colors.textMuted },
});
