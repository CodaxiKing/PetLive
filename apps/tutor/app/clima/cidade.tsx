import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Apoio, Linha, Lista } from '../../src/components/Design';
import { Campo } from '../../src/components/Campo';
import { HeroiOnda } from '../../src/components/HeroiOnda';
import { buscarCidades, type Cidade } from '../../src/clima/cidades';
import { usarCidade } from '../../src/clima/clima';
import { textoDeErro } from '../../src/lib/erros';
import { voltarOuInicio } from '../../src/lib/voltar';
import { colors } from '../../src/theme/colors';

/** Cidade do alerta de clima, para quem não quer usar a localização. */
export default function EscolherCidade() {
  const [busca, setBusca] = useState('');
  const [salvando, setSalvando] = useState(false);
  const lista = buscarCidades(busca);

  async function escolher(c: Cidade) {
    if (salvando) return;
    setSalvando(true);
    try {
      await usarCidade(c);
      voltarOuInicio();
    } catch (e) {
      Alert.alert('Não deu para salvar', textoDeErro(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="predio" subtitulo="Alertas de clima" titulo="Escolha a cidade" />
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Campo rotulo="Buscar capital" value={busca} onChangeText={setBusca} placeholder="Ex.: Recife" autoCorrect={false} />
        {lista.length ? (
          <Lista>
            {lista.map((c) => <Linha key={c.nome} titulo={c.nome} sub={c.uf} onPress={() => { void escolher(c); }} />)}
          </Lista>
        ) : (
          <Apoio texto="Só temos as capitais por enquanto. Escolha a mais perto ou use a localização do celular." />
        )}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40, gap: 14 },
});
