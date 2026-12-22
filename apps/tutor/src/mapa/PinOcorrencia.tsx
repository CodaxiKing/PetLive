import { StyleSheet, View } from 'react-native';
import { Icone } from '../components/Icone';
import { colors } from '../theme/colors';

/** Onde o pet sumiu ou foi achado (vermelho, pata) e onde alguém o viu (azul, olho). */
export type MarcaMapa = 'pet' | 'visto';

export function PinOcorrencia({ marca }: { marca: MarcaMapa }) {
  return (
    <View style={[estilos.pin, marca === 'visto' && estilos.visto]}>
      <Icone nome={marca === 'pet' ? 'pata' : 'olho'} size={18} cor={colors.white} espessura={2.4} />
    </View>
  );
}

const estilos = StyleSheet.create({
  pin: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: colors.white,
    backgroundColor: colors.emergency,
    alignItems: 'center',
    justifyContent: 'center',
  },
  visto: { backgroundColor: colors.primaryDeep },
});
