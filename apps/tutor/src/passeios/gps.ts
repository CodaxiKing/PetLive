import { AppState } from 'react-native';
import * as Location from 'expo-location';
import type { GpsPasseio } from './gravador';

/** O pedido de permissão tira o app do primeiro plano por um instante: espera ele voltar. */
async function esperarAppAtivo(limiteMs = 3000) {
  for (let i = 0; i < limiteMs / 100 && AppState.currentState !== 'active'; i++) await new Promise((r) => setTimeout(r, 100));
}

export const gpsPasseio: GpsPasseio = {
  async observar(ponto, erro) {
    // Só pede quando falta: no Android, pedir de novo abre uma tela invisível e o
    // app acha que saiu do primeiro plano, o que pausava o passeio recém-iniciado.
    let permissao = await Location.getForegroundPermissionsAsync();
    if (!permissao.granted || permissao.android?.accuracy === 'coarse') {
      permissao = await Location.requestForegroundPermissionsAsync();
      await esperarAppAtivo();
    }
    if (!permissao.granted) throw new Error('Autorize a localização nas configurações do aparelho para gravar o passeio.');
    if (permissao.android?.accuracy === 'coarse') throw new Error('Ative a localização precisa nas configurações do aparelho para gravar o trajeto.');
    if (!await Location.hasServicesEnabledAsync()) throw new Error('Ative o GPS do aparelho e tente novamente.');
    if (AppState.currentState !== 'active') throw new Error('Volte ao app para iniciar ou retomar o passeio.');
    const assinatura = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 3 },
      (p) => ponto({ lat: p.coords.latitude, lng: p.coords.longitude, instante: p.timestamp, precisao: p.coords.accuracy ?? Infinity }),
      () => erro('O GPS foi interrompido. O passeio foi pausado; confira a localização e retome.'),
    );
    return () => assinatura.remove();
  },
};
