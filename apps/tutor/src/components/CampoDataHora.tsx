import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Campo } from './Campo';
import { Icone } from './Icone';

/**
 * Data e hora em dois campos comuns ("22/12/2026" e "14:30"). Por fora o
 * valor continua no formato local AAAA-MM-DDTHH:mm; enquanto a data estiver
 * incompleta, devolve um texto que a validação do formulário recusa.
 */
export function CampoDataHora({ rotuloData, rotuloHora, valor, onMudar }: { rotuloData: string; rotuloHora: string; valor: string; onMudar: (v: string) => void }) {
  const [data, setData] = useState(() => valor.slice(0, 10).split('-').reverse().join('/'));
  const [hora, setHora] = useState(() => valor.slice(11, 16));

  function mudar(novaData: string, novaHora: string) {
    setData(novaData);
    setHora(novaHora);
    onMudar(`${novaData.split('/').reverse().join('-')}T${novaHora}`);
  }

  return (
    <View style={estilos.linha}>
      <View style={estilos.data}>
        <Campo rotulo={rotuloData} mascara="data" placeholder="DD/MM/AAAA" value={data} onChangeText={(t) => mudar(t, hora)} icone={<Icone nome="calendario" size={20} />} />
      </View>
      <View style={estilos.hora}>
        <Campo rotulo={rotuloHora} mascara="hora" placeholder="00:00" value={hora} onChangeText={(t) => mudar(data, t)} icone={<Icone nome="relogio" size={20} />} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', gap: 10 },
  data: { flex: 3, minWidth: 0 },
  hora: { flex: 2, minWidth: 0 },
});
