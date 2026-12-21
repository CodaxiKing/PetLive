"use client";
// Carga de uma lista do painel com recarga discreta: de tempos em tempos
// enquanto a página está visível, ao voltar para a aba e quando a tela pede.
// A recarga troca só os dados; o que a tela guarda (janela aberta, texto
// digitado) fica onde está.
import { useCallback, useEffect, useRef, useState } from "react";
import { mensagemDoErro } from "@/lib/lojista/painel";

type Guardado<T> = { fonte: unknown; dados: T | null; erro: string | null };

/**
 * `buscar` precisa ser estável (useMemo/useCallback): quando ele muda, a tela
 * volta para "carregando" e busca de novo. `null` não busca nada.
 */
export function useCarga<T>(buscar: (() => Promise<T>) | null, intervaloMs: number) {
  const [guardado, setGuardado] = useState<Guardado<T> | null>(null);
  const [buscando, setBuscando] = useState<unknown>(null);
  const atual = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    if (!buscar) return;
    const fonte = buscar;
    let vivo = true, revisao = 0;
    async function carregar() {
      const versao = ++revisao;
      await Promise.resolve();
      if (!vivo) return;
      setBuscando(fonte);
      try {
        const dados = await fonte();
        if (vivo && versao === revisao) setGuardado({ fonte, dados, erro: null });
      } catch (e) {
        const erro = mensagemDoErro(e, "Não foi possível carregar. Confira a conexão e tente de novo.");
        // Falha numa recarga não apaga o que já estava na tela.
        if (vivo && versao === revisao) setGuardado(a => a && a.fonte === fonte && a.dados !== null ? { ...a, erro } : { fonte, dados: null, erro });
      } finally {
        if (vivo && versao === revisao) setBuscando(null);
      }
    }
    atual.current = carregar;
    void carregar();
    const visivel = () => { if (document.visibilityState === "visible") void carregar(); };
    const timer = setInterval(visivel, intervaloMs);
    document.addEventListener("visibilitychange", visivel);
    return () => { vivo = false; clearInterval(timer); document.removeEventListener("visibilitychange", visivel); };
  }, [buscar, intervaloMs]);

  const recarregar = useCallback(() => atual.current(), []);
  const meu = buscar && guardado?.fonte === buscar ? guardado : null;
  return {
    dados: meu?.dados ?? null,
    erro: meu?.erro ?? null,
    /** Primeira carga (ou troca de filtro): ainda não há o que mostrar. */
    carregando: !!buscar && !meu,
    /** Há uma busca em curso, com ou sem dados na tela. */
    atualizando: !!buscar && buscando === buscar,
    recarregar,
  };
}

/** "Agora" guardado em estado e renovado por um relógio, para prazos na tela. */
export function useAgora(intervaloMs = 30_000): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setAgora(Date.now()), intervaloMs);
    return () => clearInterval(timer);
  }, [intervaloMs]);
  return agora;
}
