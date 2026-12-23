"use client";
// Avisos com o painel aberto: confere as lojas a cada 20 segundos (mesmo com a
// aba em segundo plano), toca um som, conta no menu e no título da aba e mostra
// a notificação do navegador quando a pessoa ativou.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { LojaDaConta } from "@/lib/lojista/acesso";
import { novidades, pendentesDasLojas, tituloDaAba, type Pendente } from "@/lib/lojista/avisos";
import { listarEmergencias, listarSolicitacoes } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";

const INTERVALO = 20_000;
/** Loja escolhida no seletor do painel. */
export const CHAVE_LOJA = "petlive-lojista-loja";

let audio: AudioContext | null = null;
/** O navegador só libera o som depois de um toque na página. */
function prepararSom() {
  try { audio ??= new AudioContext(); if (audio.state === "suspended") void audio.resume().catch(() => undefined); } catch { /* sem áudio: ficam os outros avisos */ }
}
function tocar(urgente: boolean) {
  if (!audio || audio.state !== "running") return;
  const notas = urgente ? [880, 660, 880, 660] : [660, 880];
  notas.forEach((hz, i) => {
    const inicio = audio!.currentTime + i * 0.2;
    const som = audio!.createOscillator(), volume = audio!.createGain();
    som.frequency.value = hz;
    volume.gain.setValueAtTime(0.0001, inicio);
    volume.gain.exponentialRampToValueAtTime(0.25, inicio + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.18);
    som.connect(volume).connect(audio!.destination);
    som.start(inicio); som.stop(inicio + 0.19);
  });
}

/** Pendentes de todas as lojas da conta e o que acabou de chegar. */
export function useAvisosDaLoja(lojas: LojaDaConta[]) {
  const [pendentes, setPendentes] = useState<Pendente[]>([]);
  const [novos, setNovos] = useState<Pendente[]>([]);
  const chave = lojas.map(l => `${l.id}:${l.kind}:${l.name}`).join("|");
  // A lista de lojas muda de objeto a cada conferida do acesso; o conteúdo, raramente.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const estaveis = useMemo(() => lojas, [chave]);
  useEffect(() => {
    if (!estaveis.length) return;
    let vivo = true, ocupado = false;
    let vistos: Set<string> | null = null;
    async function conferir() {
      if (ocupado) return;
      ocupado = true;
      try {
        const c = supabaseLojista();
        const lidas = await Promise.all(estaveis.map(async l => {
          const [pedidos, emergencias] = await Promise.all([listarSolicitacoes(c, l.id, "aguardando"), l.kind === "clinica" ? listarEmergencias(c, l.id) : []]);
          return { id: l.id, nome: l.name, pedidos, emergencias };
        }));
        if (!vivo) return;
        const agora = pendentesDasLojas(lidas, estaveis.length > 1);
        const chegaram = novidades(vistos, agora);
        vistos = new Set([...(vistos ?? []), ...agora.map(p => p.id)]);
        setPendentes(agora);
        // Respondido em outra tela ou vencido: some da faixa também.
        setNovos(n => [...chegaram, ...n].filter(p => agora.some(a => a.id === p.id)));
        if (chegaram.length) {
          tocar(chegaram.some(p => p.tipo === "emergencia"));
          notificar(chegaram);
        }
      } catch { /* sem conexão: tenta de novo na próxima volta */ } finally { ocupado = false; }
    }
    void conferir();
    const timer = setInterval(() => { void conferir(); }, INTERVALO);
    const voltou = () => { if (document.visibilityState === "visible") void conferir(); };
    document.addEventListener("visibilitychange", voltou);
    window.addEventListener("pointerdown", prepararSom);
    window.addEventListener("keydown", prepararSom);
    return () => { vivo = false; clearInterval(timer); document.removeEventListener("visibilitychange", voltou); window.removeEventListener("pointerdown", prepararSom); window.removeEventListener("keydown", prepararSom); };
  }, [estaveis]);
  // O título muda a cada página; confere sempre que a tela atualiza.
  const quantos = estaveis.length ? pendentes.length : 0;
  useEffect(() => {
    const acertar = () => { const novo = tituloDaAba(document.title, quantos); if (novo !== document.title) document.title = novo; };
    acertar();
    const observador = new MutationObserver(acertar);
    observador.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => { observador.disconnect(); document.title = tituloDaAba(document.title, 0); };
  }, [quantos]);
  const dispensar = useCallback(() => setNovos([]), []);
  // Sem lojas (saiu da conta), nada da conta anterior fica na tela.
  return estaveis.length ? { pendentes, novos, dispensar } : { pendentes: [], novos: [], dispensar };
}

function notificar(chegaram: Pendente[]) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted" || document.visibilityState === "visible") return;
  for (const p of chegaram.slice(0, 3)) {
    try {
      const aviso = new Notification(p.titulo, { body: p.texto, tag: p.id, icon: "/logo-petlive.png", requireInteraction: p.tipo === "emergencia" });
      aviso.onclick = () => {
        try { window.localStorage.setItem(CHAVE_LOJA, p.loja); } catch { /* abre na loja que já estava escolhida */ }
        window.focus(); window.location.assign(p.href);
      };
    } catch { /* Android: o Chrome não aceita este tipo de aviso; ficam o som e o título */ }
  }
}

/** Faixa no topo da página com o que acabou de chegar. */
export function FaixaNovos({ novos, dispensar, selecionar }: { novos: Pendente[]; dispensar: () => void; selecionar: (loja: string) => void }) {
  const p = novos[0];
  return <div role="status" aria-live="assertive">
    {p ? <div className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 md:px-9 ${p.tipo === "emergencia" ? "bg-perigo text-white" : "bg-azul text-tinta"}`}>
      <p className="min-w-0 text-sm"><strong className="block text-base">{p.titulo}{novos.length > 1 ? ` e mais ${novos.length - 1}` : ""}</strong>{p.texto}</p>
      <div className="flex items-center gap-3">
        <Link href={p.href} onClick={() => { selecionar(p.loja); dispensar(); }} className="inline-flex min-h-11 items-center rounded-full bg-white px-6 text-sm font-bold text-tinta">Ver e responder</Link>
        <button type="button" onClick={dispensar} className="min-h-11 px-2 text-sm font-bold underline">Fechar</button>
      </div>
    </div> : null}
  </div>;
}

/** Convite para ligar os avisos do navegador; some depois da resposta. */
export function AtivarAvisos() {
  const [permissao, setPermissao] = useState<NotificationPermission | null>(() => typeof Notification === "undefined" ? null : Notification.permission);
  if (permissao !== "default") return null;
  return <button type="button" onClick={() => { prepararSom(); Notification.requestPermission().then(setPermissao, () => setPermissao("denied")); }}
    className="min-h-11 rounded-full border border-borda px-5 text-sm font-bold">Avisar pedidos novos</button>;
}
