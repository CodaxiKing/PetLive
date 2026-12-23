import { useSyncExternalStore } from 'react';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';
import { estaOffline, ouvirOffline } from '../lib/cacheOffline';
import { enviarPendentes } from '../offline/enviar';
import { descartar, estadoFila, itensDaFila, ouvirFila, reativarRecusados, type ItemFila } from '../offline/fila';
import { colors } from '../theme/colors';
import { fontFamily } from '../theme/typography';

const NOME: Record<ItemFila['tipo'], string> = { peso: 'Peso', dose: 'Remédio dado', diario: 'Diário' };
const registros = (n: number) => (n === 1 ? '1 registro' : `${n} registros`);

function resolverRecusados() {
  void itensDaFila().then((itens) => {
    const recusados = itens.filter((i) => i.erro);
    if (!recusados.length) return;
    Alert.alert(
      'Registro não aceito',
      recusados.map((i) => `${NOME[i.tipo]}, ${new Date(i.criado_em).toLocaleDateString('pt-BR')}: ${i.erro}`).join('\n'),
      [
        { text: 'Fechar', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: () => void descartar((i) => Boolean(i.erro)) },
        { text: 'Tentar de novo', onPress: () => void reativarRecusados().then(enviarPendentes).catch(() => undefined) },
      ],
    );
  });
}

/**
 * Faixa do uso sem internet: avisa que os dados são a cópia do aparelho e
 * quantos registros (remédio, peso, diário) esperam a conexão para ir.
 */
export function AvisoOffline() {
  const offline = useSyncExternalStore(ouvirOffline, estaOffline, () => false);
  const fila = useSyncExternalStore(ouvirFila, estadoFila, estadoFila);
  const esperando = fila.total - fila.recusados;
  if (!offline && !fila.total) return null;

  const texto = [
    offline ? 'Sem internet: mostrando o que estava salvo no celular.' : null,
    esperando
      ? offline
        ? `${registros(esperando)} ${esperando === 1 ? 'guardado' : 'guardados'} aqui. O envio é automático quando a conexão voltar.`
        : `${registros(esperando)} ${esperando === 1 ? 'guardado' : 'guardados'} no celular, aguardando envio.`
      : null,
    fila.recusados ? `${registros(fila.recusados)} não ${fila.recusados === 1 ? 'foi aceito' : 'foram aceitos'}. Toque para resolver.` : null,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <Pressable
      disabled={!fila.recusados}
      onPress={resolverRecusados}
      style={estilos.faixa}
      accessibilityRole={fila.recusados ? 'button' : 'alert'}
      accessibilityLiveRegion="polite"
    >
      <Text style={estilos.texto}>{texto}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  faixa: { backgroundColor: colors.warningSurface, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 },
  texto: { fontFamily: fontFamily.semiBold, fontSize: 14, lineHeight: 20, color: colors.warningText },
});
