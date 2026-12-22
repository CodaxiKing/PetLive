import { useState } from 'react';
import { Alert, View } from 'react-native';
import { router } from 'expo-router';
import { textoDeErro } from '../lib/erros';
import { Apoio, Aviso, Linha, Lista } from '../components/Design';
import { BotaoPrimario } from '../components/BotaoPrimario';
import { Icone } from '../components/Icone';
import { usarLocalizacaoDoCelular } from './clima';

/** Primeiro acesso: explica para que serve a região e deixa escolher como informar. */
export function EscolherRegiao({ onPronto }: { onPronto: () => void }) {
  const [salvando, setSalvando] = useState(false);
  async function usar() {
    setSalvando(true);
    try {
      await usarLocalizacaoDoCelular();
      onPronto();
    } catch (e) {
      Alert.alert('Não deu para usar a localização', textoDeErro(e));
    } finally {
      setSalvando(false);
    }
  }
  return (
    <>
      <Apoio texto="Com a sua região, o PetLive avisa quando o calor, o frio ou a chuva podem fazer mal ao pet." />
      <Lista>
        <Linha titulo="Aviso antes do passeio" sub="De manhã, com os melhores horários" icone="sol" tom="atencao" />
        <Linha titulo="Aviso de risco na hora" sub="Calor extremo ou chuva forte" icone="alerta" tom="perigo" />
        <Linha titulo="Dicas para cada pet" sub="Pela idade e pela raça" icone="pata" tom="azul" />
      </Lista>
      <Aviso titulo="Só a região aproximada" sub="Não guardamos o endereço nem o caminho que você faz." tom="azul" icone="escudo" />
      <View style={{ gap: 10 }}>
        <BotaoPrimario titulo="Usar minha localização" icone={<Icone nome="local" size={20} espessura={2.2} />} carregando={salvando} onPress={usar} />
        <BotaoPrimario titulo="Escolher uma cidade" claro onPress={() => router.push('/clima/cidade')} />
      </View>
    </>
  );
}
