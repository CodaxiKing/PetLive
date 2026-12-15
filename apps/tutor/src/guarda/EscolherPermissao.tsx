import { StyleSheet, Text, View } from 'react-native'
import { Tocavel } from '../components/Animacoes'
import { colors } from '../theme/colors'
import { fontFamily } from '../theme/typography'
import { PERMISSOES, type PermissaoGuarda } from './permissoes'

/** Os três níveis de acesso, com o que cada um permite. */
export function EscolherPermissao({ valor, onEscolher }: { valor: PermissaoGuarda | null; onEscolher: (p: PermissaoGuarda) => void }) {
  return (
    <View style={estilos.lista} accessibilityRole="radiogroup">
      {PERMISSOES.map((p) => {
        const ativa = p.valor === valor
        return (
          <Tocavel
            key={p.valor}
            accessibilityRole="radio"
            accessibilityState={{ checked: ativa }}
            accessibilityLabel={`${p.rotulo}. ${p.descricao}`}
            onPress={() => onEscolher(p.valor)}
            style={[estilos.opcao, ativa && estilos.opcaoAtiva]}
          >
            <Text style={estilos.rotulo}>{p.rotulo}</Text>
            <Text style={estilos.descricao}>{p.descricao}</Text>
          </Tocavel>
        )
      })}
    </View>
  )
}

const estilos = StyleSheet.create({
  lista: { gap: 8 },
  opcao: { borderRadius: 22, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.white, paddingVertical: 12, paddingHorizontal: 16, gap: 2 },
  opcaoAtiva: { borderColor: colors.black },
  rotulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  descricao: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
})
