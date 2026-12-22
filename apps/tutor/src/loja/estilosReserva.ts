import { shadow } from '../theme/tokens'
import { PILULA } from '../components/Design'
import { StyleSheet } from 'react-native'
import { colors } from '../theme/colors'
import { fontFamily } from '../theme/typography'

/** Estilos comuns das telas de reserva (creche, hotelzinho, passeio). */
export const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export const er = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  centro: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  secao: { fontFamily: fontFamily.bold, fontSize: 14, lineHeight: 20, color: colors.black, marginTop: 4, marginBottom: -4 },
  sub: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  linha: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: PILULA.base,
  opcao: { flex: 1, minHeight: 56, borderRadius: 20, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, padding: 14, gap: 2 },
  ativo: PILULA.ativa,
  chipTexto: PILULA.texto,
  opcaoTitulo: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  claro: { color: colors.white },
  dia: { width: 56, height: 66, borderRadius: 18, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 2 },
  diaSemVaga: { opacity: 0.35 },
  diaSemana: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.textMuted },
  diaNumero: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
  horario: { ...PILULA.base, minWidth: 76 },
  horarioTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  extra: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 24, minHeight: 60, paddingHorizontal: 16, paddingVertical: 12, ...shadow.card },
  aviso: { backgroundColor: colors.warningSurface, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16 },
  avisoTexto: { fontFamily: fontFamily.bold, fontSize: 14, lineHeight: 20, color: colors.warningText },
  erro: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.danger },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, gap: 8 },
  resumo: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.black, textAlign: 'center' },
})
