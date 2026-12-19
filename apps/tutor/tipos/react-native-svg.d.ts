// O phosphor-react-native é compilado a partir do código-fonte e passa
// `className` ao <Svg> (usado só na web). Os tipos do react-native-svg não
// declaram essa propriedade, e o `tsc` do app acusava erro dentro da
// biblioteca. Esta declaração só acrescenta a propriedade ao tipo.
import 'react-native-svg'

declare module 'react-native-svg/lib/typescript/elements/Svg' {
  interface SvgProps {
    className?: string
  }
}
