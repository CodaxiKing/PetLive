import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Surgir } from '../../../src/components/Animacoes'
import { AvisoOffline } from '../../../src/components/AvisoOffline'
import { useAoEnviar } from '../../../src/offline/useAoEnviar'
import { alturaRodape, Apoio, Destaque, Linha, Lista, RodapeFixo, SecaoRotulo, TextoFim } from '../../../src/components/Design'
import { HeroiOnda } from '../../../src/components/HeroiOnda'
import { GraficoBarras } from '../../../src/components/GraficoBarras'
import { Campo } from '../../../src/components/Campo'
import { usePets } from '../../../src/pets/PetsProvider'
import {
  barrasDePeso,
  carregarPesos,
  formatarKg,
  kgParaNumero,
  registrarPeso,
  variacaoSeisMeses,
  type RegistroPeso,
} from '../../../src/saude/peso'
import { dataParaExibicao } from '../../../src/saude/types'
import { colors } from '../../../src/theme/colors'
import { textoDeErro } from '../../../src/lib/erros'

/**
 * Peso do pet (redesenho, canvas "Peso"): o peso atual em destaque com a
 * variação, o gráfico, o campo de novo peso, o histórico e o atalho para o
 * escore corporal. "Registrar peso" fica fixo na base.
 */
export default function TelaPeso() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { pets, recarregar } = usePets()
  const pet = pets.find((p) => p.id === id) ?? null

  const [registros, setRegistros] = useState<RegistroPeso[]>([])
  const [carregando, setCarregando] = useState(true)
  const [novo, setNovo] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!id) return
    carregarPesos(id).then(
      (regs) => {
        setRegistros(regs)
        setCarregando(false)
      },
      () => {
        Alert.alert('Não foi possível carregar', 'Confira sua conexão e tente novamente.')
        setCarregando(false)
      },
    )
  }, [id])

  useAoEnviar(() => {
    if (id) carregarPesos(id).then(setRegistros, () => undefined)
  })

  const atual = registros.length > 0 ? registros[registros.length - 1] : null
  const variacao = variacaoSeisMeses(registros)
  const barras = barrasDePeso(registros)
  const maisRecentes = [...registros].reverse()

  async function salvar() {
    const kg = kgParaNumero(novo)
    if (kg == null) {
      Alert.alert('Peso inválido', 'Digite um valor de 0,1 a 299,9 (ex.: 4,2).')
      return
    }

    setSalvando(true)
    try {
      await registrarPeso(id, kg)
      const regs = await carregarPesos(id)
      setRegistros(regs)
      setNovo('')
      // Atualiza o peso_atual exibido no resumo e na ficha do pet.
      void recarregar()
    } catch (e) {
      Alert.alert('Não foi possível salvar', textoDeErro(e))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={estilos.tela}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <HeroiOnda icone="balanca" subtitulo={pet?.nome ?? ''} titulo="Peso" />

      <ScrollView
        style={estilos.flex}
        contentContainerStyle={[estilos.conteudo, { paddingBottom: alturaRodape() + 12 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <AvisoOffline />
        {carregando ? (
          <View style={estilos.centro}>
            <ActivityIndicator color={colors.primaryDeep} />
          </View>
        ) : (
          <>
            <Surgir>
              <Destaque
                rotulo={atual ? `Peso em ${dataParaExibicao(atual.medido_em)}` : 'Peso atual'}
                valor={atual ? `${formatarKg(atual.peso)} kg` : '—'}
                sub={variacao && variacao.delta !== 0 ? variacao.texto : atual ? null : 'Registre o primeiro peso abaixo.'}
                etiqueta={variacao && variacao.delta === 0 ? { texto: 'Estável', tom: 'ok' } : undefined}
              />
            </Surgir>

            {registros.length > 1 ? (
              <GraficoBarras titulo={barras.titulo} itens={barras.itens} />
            ) : null}

            <Campo
              rotulo="Novo peso (kg)"
              placeholder="0,0"
              keyboardType="decimal-pad"
              value={novo}
              onChangeText={setNovo}
              editable={!salvando}
            />

            {maisRecentes.length > 0 ? (
              <View style={estilos.secao}>
                <SecaoRotulo texto="Histórico" />
                <Lista>
                  {maisRecentes.map((r) => (
                    <Linha key={r.id} icone="balanca" titulo={dataParaExibicao(r.medido_em)} sub={r.pendente ? 'Aguardando envio' : null} direita={<TextoFim texto={`${formatarKg(r.peso)} kg`} />} />
                  ))}
                </Lista>
              </View>
            ) : null}

            {id ? (
              <Lista>
                <Linha
                  titulo="Condição corporal"
                  sub="O peso sozinho não diz tudo: veja o escore de 1 a 9"
                  icone="balanca"
                  tom="saude"
                  onPress={() => router.push({ pathname: '/pet/[id]/escore', params: { id } })}
                />
              </Lista>
            ) : null}

            <Apoio texto="Quem mede hoje atualiza o peso do pet e entra no histórico." />
          </>
        )}
      </ScrollView>

      <RodapeFixo titulo="Registrar peso" onPress={salvar} carregando={salvando} desabilitado={carregando} />
    </KeyboardAvoidingView>
  )
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, gap: 14 },
  secao: { gap: 8 },
  centro: { paddingVertical: 48, alignItems: 'center' },
})
