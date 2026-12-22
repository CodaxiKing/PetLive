import { useEffect, useState } from 'react';
import { consultarFotos, type FotoDoLugar } from './fotoLugar';

/** Fotos aprovadas dos lugares na tela. Sem rede ou sem foto, fica o desenho da categoria. */
export function useFotosLugares(ids: string[]): Record<string, FotoDoLugar> {
  const chave = JSON.stringify([...new Set(ids)].sort());
  const [fotos, setFotos] = useState<Record<string, FotoDoLugar>>({});
  useEffect(() => {
    let vivo = true;
    consultarFotos(JSON.parse(chave) as string[]).then(
      (f) => { if (vivo) setFotos(f); },
      () => undefined,
    );
    return () => { vivo = false; };
  }, [chave]);
  return fotos;
}
