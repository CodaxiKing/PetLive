import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { textoDeErro } from '../lib/erros';
import { eventosPorPerto, type EventoMapa } from './eventos';

export type PeriodoEventos = 'hoje' | 'semana' | 'mes';

/** Eventos por perto, com o período e o tipo escolhidos. Consulta só com a aba aberta. */
export function useEventosPerto(ativo: boolean, centro: { lat: number; lng: number }, raioKm: number) {
  const [eventos, setEventos] = useState<EventoMapa[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<PeriodoEventos>('mes');
  const [tipo, setTipo] = useState<EventoMapa['tipo'] | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const { lat, lng } = centro;

  useFocusEffect(useCallback(() => {
    if (!ativo) return;
    let vivo = true;
    setCarregando(true); setErro(null); setEventos([]);
    eventosPorPerto({ lat, lng }, raioKm, periodo, tipo)
      .then((lista) => { if (vivo) setEventos(lista); })
      .catch((e: unknown) => { if (vivo) setErro(textoDeErro(e, 'Tente novamente.')); })
      .finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  // Recria a consulta ao tocar em Tentar novamente.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativo, lat, lng, raioKm, tentativa, periodo, tipo]));

  return { eventos, carregando, erro, periodo, onPeriodo: setPeriodo, tipo, onTipo: setTipo, onTentar: () => setTentativa((n) => n + 1) };
}
