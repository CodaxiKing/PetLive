import { StyleSheet, Text, View } from 'react-native';
import { Tocavel } from './Animacoes';
import { PILULA } from './Design';

type Props = {
  opcoes: string[];
  ativo: number;
  onSelecionar: (indice: number) => void;
};

/** Troca de conteúdo da tela ("Criar conta / Entrar") nas pílulas do canvas. */
export function ControleSegmentado({ opcoes, ativo, onSelecionar }: Props) {
  return (
    <View style={estilos.linha} accessibilityRole="tablist">
      {opcoes.map((opcao, indice) => {
        const selecionado = indice === ativo;
        return (
          <Tocavel
            key={opcao}
            accessibilityRole="tab"
            accessibilityLabel={opcao}
            accessibilityState={{ selected: selecionado }}
            onPress={() => onSelecionar(indice)}
            style={[PILULA.base, selecionado && PILULA.ativa]}
          >
            <Text style={[PILULA.texto, selecionado && PILULA.textoAtivo]}>{opcao}</Text>
          </Tocavel>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
