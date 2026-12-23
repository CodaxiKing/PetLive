import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ehErroDeRede } from '../lib/cacheOffline';
import { guardarMapa, lerMapa } from './cacheMapa';
import { reunirLugares } from './descoberta';
import { lugaresSalvos } from './favoritos';
import type { Filtro } from './filtros';
import { buscarLugares, buscarPetFriendly, type Lugar } from './lugares';

type Consulta = {
  /** Aba Lugares aberta. */
  ativo: boolean;
  /** Já há posição ou bairro escolhido (os salvos não precisam). */
  temLocal: boolean;
  centro: { lat: number; lng: number };
  categoria: Filtro;
  busca: string;
  raioKm: number;
  usuario: string;
  /** A lista mudou: o cartão do lugar aberto deixa de valer. Precisa ser estável. */
  aoTrocar: () => void;
};

/**
 * Lugares da consulta do mapa. Mostra o que chega de cada fonte na hora, junta
 * os repetidos e, sem internet, abre a última cópia desta região e filtro.
 */
export function useLugaresPerto({ ativo, temLocal, centro, categoria, busca, raioKm, usuario, aoTrocar }: Consulta) {
  const [lugares, setLugares] = useState<Lugar[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  // Sem internet: mostra os últimos lugares vistos e quando foram atualizados.
  const [semRede, setSemRede] = useState<{ desde: Date | null } | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const { lat, lng } = centro;

  const iniciar = useCallback(() => {
    setLugares([]);
    aoTrocar();
    setErro(null);
    setSemRede(null);
    setCarregando(true);
  }, [aoTrocar]);

  // Revalida também ao voltar da ficha: os favoritos podem ter mudado lá.
  useFocusEffect(useCallback(() => {
    if (!ativo || (!temLocal && categoria !== 'salvos')) return;
    iniciar();
    let vivo = true;
    const chave = { usuario, lat, lng, raioKm, categoria, busca };
    const publicar = (lista: Lugar[]) => {
      setLugares(lista);
      aoTrocar();
      setErro(null);
      setSemRede(null);
      setCarregando(false);
    };
    let parciais: Lugar[] = [];
    const aoCarregar = (lista: Lugar[]) => {
      if (!vivo) return;
      parciais = reunirLugares([parciais, lista]);
      publicar(parciais);
    };
    const consulta =
      categoria === 'salvos'
        ? lugaresSalvos()
        : categoria === 'pet_friendly'
          ? buscarPetFriendly({ lat, lng }, raioKm, aoCarregar)
          : buscarLugares({
              lat,
              lng,
              categoria: categoria === '24h' || categoria === 'todos' ? null : categoria,
              busca,
              aberto24h: categoria === '24h' ? true : null,
              raioKm,
              incluirPetFriendly: categoria === 'todos',
              aoCarregar,
            });
    consulta
      .then((lista) => {
        if (!vivo) return;
        publicar(reunirLugares([lista]));
        void guardarMapa(chave, lista);
      })
      .catch(async (e: Error) => {
        if (!vivo) return;
        aoTrocar();
        if (ehErroDeRede(e.message)) {
          const ultimos = await lerMapa(chave);
          if (!vivo) return;
          setLugares(ultimos?.lugares ?? []);
          setSemRede({ desde: ultimos?.quando ?? null });
          setErro(null);
        } else {
          setLugares([]);
          setSemRede(null);
          setErro('Não foi possível consultar os lugares agora. Tente novamente em instantes.');
        }
        setCarregando(false);
      });
    return () => {
      vivo = false;
    };
  // O contador força nova consulta mesmo sem mudança de região/filtro.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativo, temLocal, lat, lng, categoria, busca, raioKm, tentativa, usuario, iniciar]));

  const refazer = useCallback(() => setTentativa((n) => n + 1), []);
  return { lugares, carregando, erro, semRede, iniciar, refazer };
}
