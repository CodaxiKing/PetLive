import { type ReactNode, type Ref } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';
import { colors } from '../theme/colors';
import { fontFamily } from '../theme/typography';
import { spacing } from '../theme/tokens';
import { aplicarMascara, TAMANHO_MASCARA, type Mascara } from '../lib/mascaras';

type Variante = 'roxo' | 'azul' | 'verde' | 'amarelo' | 'rosa' | 'neutro';

type Props = TextInputProps & {
  rotulo: string;
  variante?: Variante;
  icone?: ReactNode;
  /** Conteúdo à direita da caixa (ex.: o botão de limpar). */
  direita?: ReactNode;
  /** Data (DD/MM/AAAA), telefone ((21) 99876-5432) ou hora (09:30): os separadores entram sozinhos. */
  mascara?: Mascara;
  /** O que falta ou está errado neste campo, em texto curto abaixo da caixa. */
  erro?: string | null;
  ref?: Ref<TextInputInstance>;
};

/**
 * Campo do redesenho: rótulo acima e caixa branca com borda, com ícone à
 * direita. Com `multiline`, a caixa cresce para textos longos. A `variante` fica por compatibilidade: a cor no
 * rótulo de cada campo competia com as cores que têm significado (canvas,
 * "cor só quando tem significado").
 */
export function Campo({ rotulo, variante, icone, direita, mascara, erro, ...props }: Props) {
  return (
    <View style={estilos.bloco}>
      <Text style={estilos.rotulo}>{rotulo}</Text>
      <View style={[estilos.campo, props.multiline && estilos.campoLongo, erro ? estilos.campoErro : null]}>
        <TextInput
          // O leitor de tela anuncia o rótulo (sem isso, só o placeholder).
          accessibilityLabel={erro ? `${rotulo}. ${erro}` : rotulo}
          placeholderTextColor={colors.textMuted}
          style={[estilos.texto, props.multiline && estilos.textoLongo]}
          {...(mascara
            ? { keyboardType: mascara === 'telefone' ? 'phone-pad' : 'number-pad', maxLength: TAMANHO_MASCARA[mascara] }
            : null)}
          {...props}
          onChangeText={mascara ? (texto) => props.onChangeText?.(aplicarMascara(mascara, texto)) : props.onChangeText}
        />
        {direita ?? (icone ? <View style={estilos.icone}>{icone}</View> : null)}
      </View>
      {erro ? <Text style={estilos.erro} accessibilityRole="alert">{erro}</Text> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: 6 },
  rotulo: { fontFamily: fontFamily.bold, fontSize: 14, lineHeight: 20, color: colors.black },
  campo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#8A94A3',
    backgroundColor: colors.surface,
  },
  campoErro: { borderColor: colors.danger, borderWidth: 2 },
  erro: { fontFamily: fontFamily.semiBold, fontSize: 14, lineHeight: 20, color: colors.danger },
  campoLongo: { minHeight: 104, alignItems: 'flex-start' },
  icone: { flexShrink: 0 },
  texto: { flex: 1, minWidth: 0, paddingVertical: 12, fontFamily: fontFamily.medium, fontSize: 16, color: colors.text },
  textoLongo: { minHeight: 100, textAlignVertical: 'top' },
});
