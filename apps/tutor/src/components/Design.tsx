import { Children, Fragment, isValidElement, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { shadow } from '../theme/tokens';
import { fontFamily } from '../theme/typography';
import { Tocavel } from './Animacoes';
import { BotaoPrimario } from './BotaoPrimario';
import { Icone, type NomeIcone } from './Icone';
import { OndaTopo } from './OndaTopo';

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
 * Topo azul da marca (abas e perfil do pet): a mesma faixa com ondas das
 * outras telas, com o conteúdo livre.
 */
export function HeroiMarca({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[estilos.heroi, { paddingTop: Math.max(insets.top, 40) + 8 }, style]}>
      <OndaTopo />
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

/** Título de uma seção da tela ("Para o Thor"). */
export function SecaoRotulo({ texto }: { texto: string }) {
  return <Text style={estilos.secao} accessibilityRole="header">{texto}</Text>;
}

/** Ícone num quadrado de canto arredondado, com o fundo do tom. */
export function IconeTom({ nome, tom = 'azul', tamanho = 40 }: { nome: NomeIcone; tom?: Tom; tamanho?: number }) {
  return (
    <View style={[estilos.iconeTom, { width: tamanho, height: tamanho, borderRadius: tamanho * 0.3, backgroundColor: TONS[tom].fundo }]}>
      <Icone nome={nome} size={Math.round(tamanho / 2)} cor={TONS[tom].texto} espessura={2.2} />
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
  /** Linhas do apoio antes de cortar (padrão 2). */
  linhasSub?: number;
  icone?: NomeIcone;
  tom?: Tom;
  /** Círculo de marcar à esquerda: true feito, false a fazer. */
  marcado?: boolean;
  /** Feito sem riscar o texto (itens que continuam valendo, como um checklist). */
  semRisco?: boolean;
  /** Conteúdo da direita; sem ele, uma seta quando a linha é tocável. */
  direita?: ReactNode;
  onPress?: () => void;
  rotuloAcessivel?: string;
  /** No lugar do ícone (ex.: a foto do pet). */
  esquerda?: ReactNode;
};

/** Círculo de marcar: verde com check quando escolhido ou feito. */
export function Marca({ marcado }: { marcado: boolean }) {
  return (
    <View style={[estilos.marca, marcado && estilos.marcaFeita]}>
      {marcado ? <Icone nome="check" size={16} cor={colors.white} espessura={3} /> : null}
    </View>
  );
}

/** Linha de lista: ícone ou marcação, título, uma linha de apoio e o fim. */
export function Linha({ titulo, sub, linhasSub = 2, icone, tom, marcado, semRisco, direita, onPress, rotuloAcessivel, esquerda }: PropsLinha) {
  const conteudo = (
    <>
      {marcado === undefined ? null : <Marca marcado={marcado} />}
      {esquerda ?? (icone ? <Icone nome={icone} size={26} cor={TONS[tom ?? 'azul'].texto} espessura={2.2} /> : null)}
      <View style={estilos.flex}>
        <Text style={[estilos.linhaTitulo, marcado && !semRisco && estilos.linhaFeita]} numberOfLines={2}>{titulo}</Text>
        {sub ? <Text style={estilos.linhaSub} numberOfLines={linhasSub}>{sub}</Text> : null}
      </View>
      {direita ?? (onPress ? <Icone nome="seta" size={18} cor={colors.textMuted} espessura={2.2} /> : null)}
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

/**
 * Linhas menos usadas atrás de um toque ("Mais da saúde"): a tela mostra só
 * o principal e nada deixa de existir. O `sub` diz o que há dentro.
 */
export function GrupoLinhas({ titulo, sub, icone, tom, children }: { titulo: string; sub: string; icone: NomeIcone; tom?: Tom; children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Lista>
      <Linha
        titulo={titulo}
        sub={sub}
        icone={icone}
        tom={tom}
        rotuloAcessivel={`${titulo}. ${sub}. ${aberto ? 'Aberto, toque para esconder' : 'Fechado, toque para mostrar'}`}
        onPress={() => setAberto((a) => !a)}
        direita={
          <View style={{ transform: [{ rotate: aberto ? '-90deg' : '90deg' }] }}>
            <Icone nome="seta" size={20} cor={colors.text} espessura={2.4} />
          </View>
        }
      />
      {aberto ? children : null}
    </Lista>
  );
}

/** Texto à direita de uma linha ("17:00", "R$ 219"). */
export function TextoFim({ texto }: { texto: string }) {
  return <Text style={estilos.textoFim}>{texto}</Text>;
}

/** Botão pequeno escuro à direita de uma linha ("Feito"). */
export function BotaoLinha({ texto, onPress, desabilitado, rotuloAcessivel }: { texto: string; onPress: () => void; desabilitado?: boolean; rotuloAcessivel?: string }) {
  return (
    <Tocavel
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel ?? texto}
      disabled={desabilitado}
      onPress={onPress}
      style={[estilos.botaoLinha, desabilitado && { opacity: 0.5 }]}
    >
      <Text style={estilos.botaoLinhaTexto}>{texto}</Text>
    </Tocavel>
  );
}

const ICONE_AVISO: Record<Tom, NomeIcone> = {
  saude: 'coracao',
  dia: 'check',
  azul: 'sino',
  roxo: 'coroa',
  atencao: 'alerta',
  ok: 'check',
  perigo: 'alerta',
  neutro: 'cadeado',
};

/** Aviso colorido com ícone e uma ação opcional ("Vermífugo atrasado · Resolver"). */
export function Aviso({
  titulo,
  sub,
  tom = 'atencao',
  icone,
  acao,
  onAcao,
}: {
  titulo: string;
  sub?: string | null;
  tom?: Tom;
  /** Troca o ícone padrão do tom. */
  icone?: NomeIcone;
  acao?: string;
  onAcao?: () => void;
}) {
  return (
    <View style={[estilos.aviso, { backgroundColor: tom === 'neutro' ? colors.disabled : TONS[tom].fundo }]}>
      <Icone nome={icone ?? ICONE_AVISO[tom]} size={24} cor={TONS[tom].texto} espessura={2.2} />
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
      {rotulo ? <Text style={[estilos.destaqueRotulo, escuro && { color: colors.primary }]}>{rotulo}</Text> : null}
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
            <Text style={[estilos.numeroValor, n.tom === 'perigo' && { color: TONS.perigo.texto }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{n.valor}</Text>
            {n.sub ? <Text style={[estilos.numeroSub, n.tom && { color: TONS[n.tom].texto }]} numberOfLines={1}>{n.sub}</Text> : null}
          </>
        );
        return n.onPress ? (
          <Tocavel key={n.rotulo} accessibilityRole="button" accessibilityLabel={`${n.rotulo}: ${n.valor}`} onPress={n.onPress} estiloExterno={estilos.numeroCelula} style={[estilos.numero, estilos.flex]}>
            {corpo}
          </Tocavel>
        ) : (
          <View key={n.rotulo} style={[estilos.numeroCelula, estilos.numero]}>{corpo}</View>
        );
      })}
    </View>
  );
}

/**
 * Pílula de escolha do canvas, para telas que montam a própria lista de
 * opções: branca com borda; escura quando marcada; 44 de altura para o toque.
 */
export const PILULA = StyleSheet.create({
  base: {
    minHeight: 44,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  ativa: { backgroundColor: colors.black, borderColor: colors.black },
  texto: { fontFamily: fontFamily.bold, fontSize: 14, lineHeight: 20, color: colors.black },
  textoAtivo: { color: colors.white },
});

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

/** Rótulo pequeno acima de um grupo de opções, igual ao dos campos. */
export function RotuloCampo({ texto }: { texto: string }) {
  return <Text style={estilos.campoRotulo}>{texto}</Text>;
}

/** Texto de apoio de uma linha só, cinza. */
export function Apoio({ texto }: { texto: string }) {
  return <Text style={estilos.apoio}>{texto}</Text>;
}

const estilos = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  heroi: { overflow: 'hidden', paddingHorizontal: 20, paddingBottom: 54 },
  etiqueta: {
    alignSelf: 'center',
    fontFamily: fontFamily.bold,
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  secao: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2, color: colors.black, marginTop: 8 },
  iconeTom: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  lista: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 4, ...shadow.card },
  divisoria: { height: 1, backgroundColor: colors.border },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 12 },
  marca: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#6B7686',
    alignItems: 'center',
    justifyContent: 'center',
  },
  marcaFeita: { backgroundColor: colors.successText, borderColor: colors.successText },
  linhaTitulo: { fontFamily: fontFamily.bold, fontSize: 16, lineHeight: 22, color: colors.black },
  linhaFeita: { color: colors.textMuted, textDecorationLine: 'line-through' },
  linhaSub: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted, marginTop: 1 },
  textoFim: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 20, color: colors.black },
  botaoLinha: { height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.black, justifyContent: 'center' },
  botaoLinhaTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.white },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16 },
  avisoTitulo: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 20 },
  avisoSub: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, marginTop: 2 },
  destaque: { backgroundColor: colors.primarySurface, borderRadius: 24, padding: 18, gap: 8 },
  destaqueRotulo: { fontFamily: fontFamily.bold, fontSize: 14, lineHeight: 20, color: colors.primaryDeep },
  destaqueLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  destaqueValor: { flex: 1, fontFamily: fontFamily.extraBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: colors.black },
  barra: { height: 10, borderRadius: 5, backgroundColor: colors.white, overflow: 'hidden' },
  barraCheia: { height: 10, borderRadius: 5, backgroundColor: colors.primaryDeep },
  destaqueSub: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  numeroCelula: { flexBasis: '46%', flexGrow: 1 },
  numero: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 2, ...shadow.card },
  numeroRotulo: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.textMuted },
  numeroValor: { fontFamily: fontFamily.extraBold, fontSize: 22, lineHeight: 28, color: colors.black },
  numeroSub: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.textMuted },
  pilulasBloco: { gap: 8 },
  campoRotulo: { fontFamily: fontFamily.bold, fontSize: 14, lineHeight: 20, color: colors.black },
  pilulas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pilula: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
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
  rodapeNota: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
  apoio: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 22, color: colors.textMuted },
});
