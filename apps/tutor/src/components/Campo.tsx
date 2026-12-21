import { type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors } from '../theme/colors';
import { fontFamily, typography } from '../theme/typography';
import { spacing } from '../theme/tokens';
import { aplicarMascara, TAMANHO_MASCARA, type Mascara } from '../lib/mascaras';

type Variante = 'roxo' | 'azul' | 'verde' | 'amarelo' | 'rosa' | 'neutro';

type Props = TextInputProps & {
  rotulo: string;
  variante?: Variante;
  icone?: ReactNode;
  /** Data (DD/MM/AAAA), telefone ((21) 99876-5432) ou hora (09:30): os separadores entram sozinhos. */
  mascara?: Mascara;
};

/**
 * Campo do redesenho: caixa branca com borda, rótulo pequeno cinza, ícone
 * à esquerda e texto forte. A `variante` fica por compatibilidade: a cor no
 * rótulo de cada campo competia com as cores que têm significado (canvas,
 * "cor só quando tem significado").
 */
export function Campo({ rotulo, variante, icone, mascara, ...props }: Props) {
  return (
    <View style={[estilos.campo, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {icone ? <View style={estilos.icone}>{icone}</View> : null}

      <View style={estilos.conteudo}>
        <Text style={[estilos.rotulo, { color: colors.textMuted }]}>{rotulo}</Text>
        <TextInput
          // O leitor de tela anuncia o rótulo (sem isso, só o placeholder).
          accessibilityLabel={rotulo}
          placeholderTextColor={colors.textMuted}
          style={[estilos.texto, { color: colors.text }]}
          {...(mascara
            ? { keyboardType: mascara === 'telefone' ? 'phone-pad' : 'number-pad', maxLength: TAMANHO_MASCARA[mascara] }
            : null)}
          {...props}
          onChangeText={mascara ? (texto) => props.onChangeText?.(aplicarMascara(mascara, texto)) : props.onChangeText}
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: spacing.xl,
    minHeight: 60,
  },
  icone: {
    flexShrink: 0,
  },
  conteudo: {
    flex: 1,
    minWidth: 0,
  },
  rotulo: {
    ...typography.label,
    fontSize: 12,
    marginBottom: 2,
  },
  texto: {
    ...typography.body,
    fontFamily: fontFamily.semiBold,
    fontSize: 16,
    paddingVertical: 0,
  },
});
