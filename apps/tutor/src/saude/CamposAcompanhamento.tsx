import { CaixaFoto } from '../components/CaixaFoto'
import { Campo } from '../components/Campo'
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { escolherFoto, type AtivoFoto } from '../pets/CampoFoto'
import { dataParaExibicao, dataParaIso } from '../pets/types'
import { colors } from '../theme/colors'
import { fontFamily } from '../theme/typography'
import { LIMITE_OBSERVACAO_MARCACAO, lerTamanho, validarRegistroMarcacao } from './corpoRegras'
import { isoLocal } from './diarioRegras'

export type FormAcompanhamento = { data: string; tamanho: string; observacao: string; foto: AtivoFoto | null }

export const acompanhamentoVazio = (): FormAcompanhamento => ({ data: dataParaExibicao(isoLocal(new Date())), tamanho: '', observacao: '', foto: null })

/** Nada preenchido além da data: na marcação nova, o primeiro acompanhamento é opcional. */
export const acompanhamentoEmBranco = (f: FormAcompanhamento) => !f.tamanho.trim() && !f.observacao.trim() && !f.foto

/** Confere o formulário. Devolve a mensagem do problema ou os valores prontos (sem a foto, que ainda vai ser enviada). */
export function lerAcompanhamento(f: FormAcompanhamento): { erro: string } | { data: string; tamanho_mm: number | null; observacao: string | null } {
  const data = dataParaIso(f.data)
  if (!data) return { erro: 'Confira a data (DD/MM/AAAA).' }
  const tamanho = lerTamanho(f.tamanho)
  if (tamanho === undefined) return { erro: 'Digite o tamanho em milímetros, de 1 a 500, como 8 ou 12,5.' }
  const observacao = f.observacao.trim() || null
  const erro = validarRegistroMarcacao({ data, tamanho_mm: tamanho, observacao, temFoto: Boolean(f.foto) }, isoLocal(new Date()))
  return erro ? { erro } : { data, tamanho_mm: tamanho, observacao }
}

/** Campos de um acompanhamento da marcação: data, tamanho, anotação e foto. */
export function CamposAcompanhamento({ valor, onMudar }: { valor: FormAcompanhamento; onMudar: (v: FormAcompanhamento) => void }) {
  const mudar = (parte: Partial<FormAcompanhamento>) => onMudar({ ...valor, ...parte })

  function pedirFoto() {
    const escolher = (origem: 'galeria' | 'camera') => () => {
      escolherFoto(origem, false).then((f) => f && mudar({ foto: f }), () => undefined)
    }
    Alert.alert('Foto da marcação', 'Para comparar depois, fotografe sempre na mesma distância e com boa luz. Uma régua ou moeda ao lado ajuda a ver o tamanho.', [
      { text: 'Galeria', onPress: escolher('galeria') },
      { text: 'Câmera', onPress: escolher('camera') },
      { text: 'Cancelar', style: 'cancel' },
    ])
  }

  return (
    <>
      <View style={estilos.linha}>
        <View style={estilos.flex}><Campo rotulo="Data" mascara="data" placeholder="DD/MM/AAAA" value={valor.data} onChangeText={(data) => mudar({ data })} /></View>
        <View style={estilos.flex}><Campo rotulo="Tamanho (mm)" placeholder="Opcional" value={valor.tamanho} onChangeText={(tamanho) => mudar({ tamanho })} keyboardType="decimal-pad" maxLength={5} /></View>
      </View>

      <Campo
        rotulo="Anotação"
        placeholder="Opcional: aspecto, cor, se incomoda"
        value={valor.observacao}
        onChangeText={(observacao) => mudar({ observacao })}
        multiline
        maxLength={LIMITE_OBSERVACAO_MARCACAO}
      />

      {valor.foto ? (
        <View style={estilos.foto}>
          <Image source={{ uri: valor.foto.uri }} style={estilos.fotoImagem} accessibilityLabel="Foto da marcação" />
          <View style={estilos.fotoAcoes}>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={pedirFoto}>
              <Text style={estilos.fotoAcao}>Trocar</Text>
            </Pressable>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => mudar({ foto: null })}>
              <Text style={[estilos.fotoAcao, estilos.perigo]}>Remover</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <CaixaFoto titulo="Tirar foto" sub="Use uma moeda ao lado para comparar" onPress={pedirFoto} />
      )}
    </>
  )
}

const estilos = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  linha: { flexDirection: 'row', gap: 10 },
  foto: { backgroundColor: colors.surface, borderRadius: 24, padding: 12, gap: 10 },
  fotoImagem: { width: '100%', height: 200, borderRadius: 16, backgroundColor: colors.disabled },
  fotoAcoes: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 },
  fotoAcao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  perigo: { color: colors.danger },
})
