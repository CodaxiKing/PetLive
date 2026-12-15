import { Alert, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { Tocavel } from '../components/Animacoes'
import { Icone } from '../components/Icone'
import { mascaraData } from '../lib/mascaras'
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
        <View style={[estilos.card, estilos.flex]}>
          <Text style={estilos.rotulo}>Data</Text>
          <TextInput value={valor.data} onChangeText={(t) => mudar({ data: mascaraData(t) })} placeholder="DD/MM/AAAA" placeholderTextColor={colors.textMuted} accessibilityLabel="Data" keyboardType="number-pad" maxLength={10} style={estilos.entrada} />
        </View>
        <View style={[estilos.card, estilos.flex]}>
          <Text style={estilos.rotulo}>Tamanho (mm)</Text>
          <TextInput value={valor.tamanho} onChangeText={(tamanho) => mudar({ tamanho })} placeholder="Opcional" placeholderTextColor={colors.textMuted} accessibilityLabel="Tamanho em milímetros" keyboardType="decimal-pad" maxLength={5} style={estilos.entrada} />
        </View>
      </View>

      <TextInput
        value={valor.observacao}
        onChangeText={(observacao) => mudar({ observacao })}
        placeholder="Anotação (opcional): aspecto, cor, se incomoda"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel="Anotação"
        multiline
        maxLength={LIMITE_OBSERVACAO_MARCACAO}
        style={estilos.observacao}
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
        <Tocavel accessibilityRole="button" onPress={pedirFoto} style={estilos.adicionarFoto}>
          <Icone nome="camera" size={20} />
          <Text style={estilos.adicionarFotoTexto}>Adicionar foto</Text>
        </Tocavel>
      )}
    </>
  )
}

const estilos = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  linha: { flexDirection: 'row', gap: 10 },
  card: { backgroundColor: colors.surface, borderRadius: 22, paddingVertical: 12, paddingHorizontal: 16, gap: 6 },
  rotulo: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.textMuted },
  entrada: { height: 40, padding: 0, fontFamily: fontFamily.bold, fontSize: 17, color: colors.black },
  observacao: { backgroundColor: colors.surface, borderRadius: 22, padding: 16, minHeight: 90, textAlignVertical: 'top', fontFamily: fontFamily.medium, fontSize: 14, color: colors.black },
  foto: { backgroundColor: colors.surface, borderRadius: 24, padding: 12, gap: 10 },
  fotoImagem: { width: '100%', height: 200, borderRadius: 16, backgroundColor: colors.disabled },
  fotoAcoes: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 },
  fotoAcao: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.primaryDeep },
  perigo: { color: colors.danger },
  adicionarFoto: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 54, borderRadius: 27, backgroundColor: colors.surface },
  adicionarFotoTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
})
