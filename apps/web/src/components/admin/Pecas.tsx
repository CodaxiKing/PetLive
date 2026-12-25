"use client";

import type { ReactNode } from "react";

/** Botões lado a lado para escolher uma opção (período, grupo). */
export function Segmentos<T extends string | number>({ rotulo, valor, opcoes, aoMudar }: {
  rotulo: string;
  valor: T;
  opcoes: { valor: T; rotulo: string; n?: number }[];
  aoMudar: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={rotulo} className="admin-segmentos">
      {opcoes.map((o) => (
        <button key={o.valor} type="button" aria-pressed={o.valor === valor} onClick={() => aoMudar(o.valor)}>
          {o.rotulo}
          {o.n === undefined ? null : <span>{o.n.toLocaleString("pt-BR")}</span>}
        </button>
      ))}
    </div>
  );
}

/** Situações da assinatura: a cor nunca vai sozinha, sempre com o nome ao lado. */
export const SITUACOES: Record<string, { rotulo: string; cor: string }> = {
  ativa: { rotulo: "Ativa", cor: "#2f8f5b" },
  em_teste: { rotulo: "Em teste", cor: "#2b7fb0" },
  pagamento_falhou: { rotulo: "Pagamento falhou", cor: "#c62828" },
  cancelando: { rotulo: "Cancelamento agendado", cor: "#b7791f" },
  cancelada: { rotulo: "Cancelada", cor: "#8a93a3" },
  expirada: { rotulo: "Expirada", cor: "#8a93a3" },
};
const OUTRAS: typeof SITUACOES = {
  cortesia_terminou: { rotulo: "Terminou", cor: "#8a93a3" },
  cortesia_encerrada: { rotulo: "Encerrada antes", cor: "#8a93a3" },
  conta_ativa: { rotulo: "Ativa", cor: "#2f8f5b" },
  conta_inativa: { rotulo: "Inativa", cor: "#8a93a3" },
  conta_suspensa: { rotulo: "Suspensa", cor: "#c62828" },
  limite_ligado: { rotulo: "Limites ligados", cor: "#2f8f5b" },
  limite_desligado: { rotulo: "Limites desligados", cor: "#8a93a3" },
};

export function Situacao({ status }: { status: string }) {
  const s = SITUACOES[status] ?? OUTRAS[status] ?? { rotulo: status, cor: "#8a93a3" };
  return <span className="admin-situacao"><i style={{ background: s.cor }} aria-hidden="true" />{s.rotulo}</span>;
}

/** Forma da tela enquanto os números chegam, para nada pular de lugar. */
export function Esqueleto({ linhas = 3, altura }: { linhas?: number; altura?: number }) {
  return (
    <div role="status" className="admin-bloco admin-esqueleto" style={{ minHeight: altura }}>
      <span className="sr-only">Carregando…</span>
      {Array.from({ length: linhas }, (_, i) => <i key={i} style={{ width: `${88 - i * 17}%` }} />)}
    </div>
  );
}

export function Erro({ children, tentar }: { children: ReactNode; tentar?: () => void }) {
  return (
    <div role="alert" className="admin-erro">
      <p>{children}</p>
      {tentar ? <button type="button" onClick={tentar}>Tentar de novo</button> : null}
    </div>
  );
}
