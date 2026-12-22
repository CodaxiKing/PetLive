import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '../auth/AuthProvider';
import { Tocavel } from '../components/Animacoes';
import { Icone } from '../components/Icone';
import { colors } from '../theme/colors';
import { fontFamily } from '../theme/typography';
import { atualizarRegiaoAoAbrir, carregarClima, type Clima } from './clima';
import { cartaoClima } from './textos';

/**
 * Alerta do tempo no Início. Só aparece para quem ligou o clima e quando há
 * algo a fazer; sem internet ou sem serviço, some em silêncio.
 */
export function CartaoClima() {
  const { user } = useAuth();
  const tutorId = user?.id;
  const [clima, setClima] = useState<Clima | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!tutorId) return;
      let vivo = true;
      atualizarRegiaoAoAbrir(tutorId)
        .catch(() => undefined)
        .then(() => carregarClima(tutorId))
        .then((c) => { if (vivo) setClima(c); }, () => { if (vivo) setClima(null); });
      return () => { vivo = false; };
    }, [tutorId]),
  );

  const texto = clima ? cartaoClima(clima.resumo) : null;
  if (!clima || !texto) return null;
  const s = clima.resumo.situacao;
  const cor = s === 'extremo' ? { fundo: colors.dangerSurface, texto: colors.emergency } : s === 'calor' ? { fundo: colors.warningSurface, texto: '#6E4F0E' } : { fundo: colors.primarySurface, texto: colors.primaryDeep };
  return (
    <Tocavel accessibilityRole="button" accessibilityLabel={`${texto.titulo}. ${texto.sub}`} onPress={() => router.push('/clima')} escala={0.98} style={[estilos.cartao, { backgroundColor: cor.fundo }]}>
      <Icone nome={s === 'extremo' ? 'alerta' : s === 'chuva' ? 'gota' : s === 'frio' ? 'cama' : 'sol'} size={28} cor={cor.texto} espessura={2.2} />
      <View style={estilos.flex}>
        <Text style={estilos.titulo}>{texto.titulo}</Text>
        <Text style={[estilos.sub, { color: cor.texto }]}>{texto.sub}</Text>
      </View>
      <Icone nome="seta" size={18} cor={cor.texto} espessura={2.2} />
    </Tocavel>
  );
}

const estilos = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  cartao: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 16 },
  titulo: { fontFamily: fontFamily.extraBold, fontSize: 16, lineHeight: 22, color: colors.black },
  sub: { fontFamily: fontFamily.semiBold, fontSize: 14, lineHeight: 20 },
});
