import * as Sentry from '@sentry/react-native';
import { router, type ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { fontFamily } from '../theme/typography';
import { BotaoPrimario } from './BotaoPrimario';
import { Icone } from './Icone';

/**
 * Aparece no lugar de uma tela que quebrou, em vez de fechar o app. Usa o
 * mínimo de peças: se algo do app está com defeito, ela ainda precisa abrir.
 * O SOS continua ao alcance.
 */
export function TelaErro({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    // Sem DSN configurado o Sentry não envia nada.
    Sentry.captureException(error);
  }, [error]);

  const ir = (destino: '/' | '/sos/primeiros-socorros') => {
    // Quando o erro é do app inteiro não há rota para abrir: aí só recomeça.
    try {
      router.replace(destino);
    } catch {
      // Segue para o retry.
    }
    void retry();
  };

  return (
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo}>
      <View style={estilos.centro} accessibilityLiveRegion="polite">
        <View style={estilos.icone}>
          <Icone nome="alerta" size={40} cor={colors.primaryDeep} />
        </View>
        <Text style={estilos.titulo} accessibilityRole="header">
          Algo deu errado
        </Text>
        <Text style={estilos.texto}>Esta tela não abriu como deveria. O que você já salvou continua guardado.</Text>
      </View>
      <View style={estilos.acoes}>
        <BotaoPrimario titulo="Tentar de novo" onPress={() => void retry()} />
        <BotaoPrimario titulo="Voltar para o início" claro onPress={() => ir('/')} />
        <Pressable accessibilityRole="button" onPress={() => ir('/sos/primeiros-socorros')} style={({ pressed }) => [estilos.sos, pressed && { opacity: 0.8 }]}>
          <Text style={estilos.sosTitulo}>Emergência com o pet?</Text>
          <Text style={estilos.sosTexto}>Abrir os primeiros socorros</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 72, paddingBottom: 32, gap: 24 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  icone: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.primarySurface, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  titulo: { fontFamily: fontFamily.extraBold, fontSize: 26, lineHeight: 32, color: colors.text, textAlign: 'center' },
  texto: { fontFamily: fontFamily.regular, fontSize: 16, lineHeight: 23, color: colors.textMuted, textAlign: 'center' },
  acoes: { gap: 12 },
  sos: { backgroundColor: colors.dangerSurface, borderRadius: 22, padding: 16, gap: 2 },
  sosTitulo: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.danger },
  sosTexto: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.text },
});
