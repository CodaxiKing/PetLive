import { StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { List } from 'phosphor-react-native/src/icons/List';
import { Tocavel } from '../components/Animacoes';
import { colors } from '../theme/colors';
import { shadow } from '../theme/tokens';

/**
 * Menu (três tracinhos) no topo do Início, ao lado do sino: abre o Perfil,
 * que saiu do menu inferior para o SOS ficar no centro.
 */
export function BotaoPerfil() {
  return (
    <Tocavel
      accessibilityRole="button"
      accessibilityLabel="Abrir menu do perfil"
      onPress={() => router.push('/perfil')}
      style={estilos.botao}
    >
      <List size={22} color={colors.black} weight="bold" />
    </Tocavel>
  );
}

const estilos = StyleSheet.create({
  botao: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
});
