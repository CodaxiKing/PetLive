import { Platform } from 'react-native';
import Constants from 'expo-constants';

/**
 * O build tem a chave do Maps SDK desta plataforma (app.config.js grava
 * extra.mapaGoogle). Fica separado de lugares.ts para os testes trocarem
 * o valor sem carregar o React Native.
 */
export function buildTemMapaGoogle(): boolean {
  const chaves = Constants.expoConfig?.extra?.mapaGoogle as { android?: boolean; ios?: boolean } | undefined;
  return Boolean(Platform.OS === 'ios' ? chaves?.ios : chaves?.android);
}
