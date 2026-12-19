import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { colors } from '../theme/colors'
import { fontFamily } from '../theme/typography'
import { pessoasQueCuidam, type QuemCuida } from './permissoes'

/** Folha "Quem faz?": escolhe a pessoa que fica com um cuidado e recebe o aviso. */
export function EscolherResponsavel({
  visivel,
  cuidado,
  cuidadores,
  atual,
  onEscolher,
  onFechar,
}: {
  visivel: boolean
  /** Nome do cuidado, mostrado no topo. */
  cuidado?: string
  cuidadores: QuemCuida | null | undefined
  atual: string | null | undefined
  onEscolher: (id: string | null) => void
  onFechar: () => void
}) {
  const opcoes: { id: string | null; nome: string }[] = [{ id: null, nome: 'Ninguém em especial' }, ...pessoasQueCuidam(cuidadores)]
  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={onFechar}>
      <Pressable style={estilos.fundo} onPress={onFechar} accessibilityLabel="Fechar">
        <View style={estilos.folha}>
          <Text style={estilos.titulo} accessibilityRole="header">Quem faz?</Text>
          {cuidado ? <Text style={estilos.sub} numberOfLines={2}>{cuidado}</Text> : null}
          {opcoes.map((o) => {
            const ativa = (atual ?? null) === o.id
            return (
              <Pressable
                key={o.id ?? 'ninguem'}
                accessibilityRole="radio"
                accessibilityState={{ checked: ativa }}
                onPress={() => {
                  onFechar()
                  if (!ativa) onEscolher(o.id)
                }}
                style={[estilos.opcao, ativa && estilos.opcaoAtiva]}
              >
                <Text style={estilos.opcaoTexto}>{o.nome}</Text>
              </Pressable>
            )
          })}
          <Text style={estilos.sub}>O aviso deste cuidado vai para quem você escolher. Sem ninguém, vai para quem criou o lembrete.</Text>
        </View>
      </Pressable>
    </Modal>
  )
}

const estilos = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  folha: { backgroundColor: colors.white, borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 24, paddingBottom: 40, gap: 8 },
  titulo: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  opcao: { minHeight: 52, justifyContent: 'center', borderRadius: 18, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 16 },
  opcaoAtiva: { borderColor: colors.black, backgroundColor: colors.surface },
  opcaoTexto: { fontFamily: fontFamily.semiBold, fontSize: 15, color: colors.black },
})
