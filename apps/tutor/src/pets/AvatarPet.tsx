import { Image, StyleSheet, View } from 'react-native'
import { Mascote } from '../components/Mascote'
import { colors } from '../theme/colors'
import { desenhoDaBorda } from './bordas'
import type { Especie } from './types'

type Props = {
  especie: Especie
  /** `foto_url` do pet; sem foto cai no mascote da espécie. */
  foto?: string | null
  size?: number
  /** `borda` do pet (BUSINESS.md 5.46). O avatar continua com o mesmo tamanho. */
  borda?: string | null
}

/** Avatar circular do pet: foto quando existe, senão o mascote, com a borda escolhida. */
export function AvatarPet({ especie, foto, size = 52, borda }: Props) {
  const desenho = desenhoDaBorda(borda)
  // Cada anel ocupa uma fração do avatar, para a borda aparecer também nos pequenos.
  const anel = desenho.anel ? Math.max(2, Math.round(size * 0.07)) : 0
  const meio = desenho.anel && desenho.meio ? Math.max(1.5, Math.round(size * 0.04)) : 0
  const dentro = size - 2 * (anel + meio)
  const estilo = { width: dentro, height: dentro, borderRadius: dentro / 2 }
  const retrato = (
    <View style={[estilos.caixa, estilo, anel ? estilos.semContorno : null]}>
      {foto ? (
        <Image source={{ uri: foto }} style={estilo} accessibilityLabel="Foto do pet" />
      ) : (
        <Mascote especie={especie} size={dentro} recorte />
      )}
    </View>
  )
  if (!desenho.anel) return retrato
  return (
    <View style={[estilos.anel, { width: size, height: size, borderRadius: size / 2, backgroundColor: desenho.anel }]}>
      {meio ? (
        <View style={[estilos.anel, { width: size - 2 * anel, height: size - 2 * anel, borderRadius: (size - 2 * anel) / 2, backgroundColor: desenho.meio }]}>
          {retrato}
        </View>
      ) : retrato}
    </View>
  )
}

const estilos = StyleSheet.create({
  caixa: {
    overflow: 'hidden',
    backgroundColor: colors.primarySurface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  semContorno: { borderWidth: 0 },
  anel: { alignItems: 'center', justifyContent: 'center' },
})
