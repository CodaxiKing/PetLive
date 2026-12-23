import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { BotaoPrimario } from '../components/BotaoPrimario';
import { Mascote } from '../components/Mascote';
import { colors } from '../theme/colors';
import { shadow } from '../theme/tokens';
import { fontFamily } from '../theme/typography';

/** Início de quem ainda não tem pet: um passo só, no lugar da lista do dia. */
export function CartaoComecar() {
  return (
    <View style={estilos.cartao}>
      <Mascote especie="cao" size={112} />
      <Text accessibilityRole="header" style={estilos.titulo}>Comece pelo seu pet</Text>
      <Text style={estilos.texto}>Conte quem é o seu pet. Leva um minuto, e o app já começa a avisar das vacinas e dos cuidados.</Text>
      <View style={estilos.botao}>
        <BotaoPrimario titulo="Cadastrar meu pet" onPress={() => router.push('/pet/novo?primeiroAcesso=1')} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: 24, padding: 20, ...shadow.card },
  titulo: { fontFamily: fontFamily.extraBold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.black, textAlign: 'center' },
  texto: { fontFamily: fontFamily.regular, fontSize: 16, lineHeight: 23, color: colors.textMuted, textAlign: 'center' },
  botao: { alignSelf: 'stretch', marginTop: 8 },
});
