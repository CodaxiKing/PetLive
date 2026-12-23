import { useEffect, useRef } from 'react';
import { estadoFila, ouvirFila } from './fila';

/** Chama `recarregar` quando algo que esperava envio chega ao servidor (ou é descartado). */
export function useAoEnviar(recarregar: () => void): void {
  const atual = useRef(recarregar);
  useEffect(() => {
    atual.current = recarregar;
  }, [recarregar]);
  useEffect(() => {
    let total = estadoFila().total;
    return ouvirFila(() => {
      const novo = estadoFila().total;
      if (novo < total) atual.current();
      total = novo;
    });
  }, []);
}
