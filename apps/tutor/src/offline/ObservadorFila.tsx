import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { estaOffline, ouvirOffline } from '../lib/cacheOffline';
import { usePets } from '../pets/PetsProvider';
import { enviarPendentes } from './enviar';
import { estadoFila, itensDaFila } from './fila';

const INTERVALO_MS = 30_000;

/** Envia o que foi registrado sem internet: ao abrir, ao voltar ao app e quando a rede volta. */
export function ObservadorFila() {
  const { user } = useAuth();
  const { recarregar } = usePets();
  const tutorId = user?.id;

  useEffect(() => {
    if (!tutorId) return;
    let vivo = true;
    const tentar = () => {
      enviarPendentes().then(
        (enviados) => {
          // O peso atual do pet pode ter mudado.
          if (vivo && enviados > 0) void recarregar();
        },
        () => undefined,
      );
    };
    void itensDaFila().then(tentar, () => undefined);
    const estado = AppState.addEventListener('change', (novo) => {
      if (novo === 'active') tentar();
    });
    const rede = ouvirOffline((semRede) => {
      if (!semRede) tentar();
    });
    const relogio = setInterval(() => {
      if (AppState.currentState === 'active' && (estadoFila().total > estadoFila().recusados || estaOffline())) tentar();
    }, INTERVALO_MS);
    return () => {
      vivo = false;
      estado.remove();
      rede();
      clearInterval(relogio);
    };
  }, [tutorId, recarregar]);

  return null;
}
