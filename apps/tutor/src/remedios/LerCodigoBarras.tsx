import { useRef, useState } from 'react'
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera'
import { BotaoPrimario } from '../components/BotaoPrimario'
import { colors } from '../theme/colors'
import { fontFamily } from '../theme/typography'
import { limparCodigoBarras } from './suplementos'

const TIPOS = ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'itf14'] as const

/**
 * Câmera que lê o código de barras da embalagem. Entrega o primeiro código
 * válido e fecha; sem permissão, explica e oferece autorizar.
 */
export function LerCodigoBarras({ visivel, onFechar, onLido }: { visivel: boolean; onFechar: () => void; onLido: (codigo: string) => void }) {
  const [permissao, pedirPermissao] = useCameraPermissions()
  const [erro, setErro] = useState<string | null>(null)
  const lido = useRef(false)

  function aoLer(r: BarcodeScanningResult) {
    if (lido.current) return
    const codigo = limparCodigoBarras(r.data)
    if (!codigo) return
    lido.current = true
    onLido(codigo)
  }

  return (
    <Modal visible={visivel} animationType="slide" onRequestClose={onFechar} onShow={() => {
        lido.current = false
      }}>
      <View style={estilos.tela}>
        {!permissao ? (
          <ActivityIndicator color={colors.white} accessibilityLabel="Consultando permissão da câmera" />
        ) : !permissao.granted ? (
          <View style={estilos.pedido}>
            <Text style={estilos.titulo}>Leitura do código de barras</Text>
            <Text style={estilos.texto}>O PetLive usa a câmera só para ler o código da embalagem. Nada é gravado em vídeo ou foto.</Text>
            {erro ? <Text style={estilos.erro}>{erro}</Text> : null}
            <BotaoPrimario
              titulo={permissao.canAskAgain ? 'Autorizar câmera' : 'Abrir configurações'}
              onPress={() => {
                void (permissao.canAskAgain ? pedirPermissao() : Linking.openSettings()).catch(() => setErro('Não foi possível abrir a permissão da câmera. Tente novamente.'))
              }}
            />
          </View>
        ) : (
          <>
            <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: [...TIPOS] }} onBarcodeScanned={visivel ? aoLer : undefined} />
            <View pointerEvents="none" style={estilos.moldura} />
            <Text style={estilos.dica}>Aponte para o código de barras da embalagem</Text>
          </>
        )}
        <Pressable accessibilityRole="button" onPress={onFechar} hitSlop={10} style={estilos.fechar}>
          <Text style={estilos.fecharTexto}>Cancelar</Text>
        </Pressable>
      </View>
    </Modal>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  pedido: { width: '100%', paddingHorizontal: 28, gap: 14 },
  titulo: { fontFamily: fontFamily.bold, fontSize: 20, color: colors.white },
  texto: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 22, color: colors.white },
  erro: { fontFamily: fontFamily.medium, fontSize: 14, color: colors.white },
  moldura: { width: '78%', height: 160, borderRadius: 20, borderWidth: 3, borderColor: colors.white },
  dica: { position: 'absolute', top: 80, left: 24, right: 24, textAlign: 'center', fontFamily: fontFamily.semiBold, fontSize: 15, color: colors.white },
  fechar: { position: 'absolute', bottom: 48, minHeight: 48, justifyContent: 'center', paddingHorizontal: 28, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.18)' },
  fecharTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.white },
})
