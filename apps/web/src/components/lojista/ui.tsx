"use client";
// Peças do painel do lojista, para as telas ficarem iguais entre si.
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export function Cabecalho({ sobre, titulo, children }: { sobre: string; titulo: string; children?: ReactNode }) {
  return <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
    <div><p className="text-sm font-semibold text-cinza">{sobre}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">{titulo}</h1></div>
    {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
  </div>;
}

export function Cartao({ titulo, descricao, acao, children, className = "" }: { titulo?: string; descricao?: string; acao?: ReactNode; children?: ReactNode; className?: string }) {
  return <section className={`rounded-[28px] bg-white p-6 ${className}`}>
    {titulo ? <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-xl font-bold">{titulo}</h2>{descricao ? <p className="mt-1 text-sm text-cinza">{descricao}</p> : null}</div>{acao}
    </div> : null}
    {children}
  </section>;
}

const ESTILO_BOTAO = {
  principal: "bg-tinta text-white hover:bg-tinta/90",
  claro: "border border-borda bg-white text-tinta hover:bg-suave",
  perigo: "border border-perigo/40 bg-white text-perigo hover:bg-perigo-fundo",
  destaque: "bg-azul text-tinta hover:bg-azul/80",
} as const;
export function Botao({ variante = "principal", pequeno, className = "", ...resto }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: keyof typeof ESTILO_BOTAO; pequeno?: boolean }) {
  return <button type="button" {...resto} className={`rounded-full font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${pequeno ? "px-4 py-2 text-xs" : "px-6 py-3 text-sm"} ${ESTILO_BOTAO[variante]} ${className}`} />;
}

const ESTILO_CAMPO = "w-full rounded-xl border border-borda bg-white px-3 py-2.5 text-sm text-tinta outline-none focus:border-azul-escuro disabled:bg-suave disabled:text-cinza";
/** Rótulo em cima, campo embaixo e, se houver, a ajuda ou o erro. */
export function Campo({ rotulo, ajuda, erro, children, className = "" }: { rotulo: string; ajuda?: string; erro?: string | null; children: ReactNode; className?: string }) {
  return <label className={`flex flex-col gap-1.5 text-sm font-semibold text-tinta ${className}`}>
    <span>{rotulo}</span>{children}
    {erro ? <span role="alert" className="text-xs font-medium text-perigo">{erro}</span> : ajuda ? <span className="text-xs font-normal text-cinza">{ajuda}</span> : null}
  </label>;
}
export function Entrada(p: InputHTMLAttributes<HTMLInputElement>) { return <input {...p} className={`${ESTILO_CAMPO} ${p.className ?? ""}`} />; }
export function Selecao(p: SelectHTMLAttributes<HTMLSelectElement>) { return <select {...p} className={`${ESTILO_CAMPO} ${p.className ?? ""}`} />; }
export function AreaTexto(p: TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea rows={3} {...p} className={`${ESTILO_CAMPO} ${p.className ?? ""}`} />; }
/** Liga e desliga com rótulo ao lado. */
export function Chave({ rotulo, ajuda, marcado, aoMudar, disabled }: { rotulo: string; ajuda?: string; marcado: boolean; aoMudar: (v: boolean) => void; disabled?: boolean }) {
  return <label className="flex cursor-pointer items-start gap-3 text-sm">
    <input type="checkbox" checked={marcado} disabled={disabled} onChange={e => aoMudar(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-azul-escuro" />
    <span><span className="font-semibold text-tinta">{rotulo}</span>{ajuda ? <span className="mt-0.5 block text-xs text-cinza">{ajuda}</span> : null}</span>
  </label>;
}

const ESTILO_AVISO = {
  info: "bg-azul-fundo text-azul-texto", ok: "bg-verde-fundo text-verde-texto",
  alerta: "bg-amarelo-fundo text-amarelo-texto", erro: "bg-perigo-fundo text-perigo",
} as const;
export function Aviso({ tipo = "info", children }: { tipo?: keyof typeof ESTILO_AVISO; children: ReactNode }) {
  return <p role={tipo === "erro" ? "alert" : "status"} className={`rounded-2xl px-4 py-3 text-sm font-medium ${ESTILO_AVISO[tipo]}`}>{children}</p>;
}
export function Etiqueta({ tipo = "info", children }: { tipo?: keyof typeof ESTILO_AVISO | "neutro"; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold ${tipo === "neutro" ? "bg-suave text-cinza" : ESTILO_AVISO[tipo]}`}>{children}</span>;
}

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return <p role="status" className="rounded-[28px] bg-white p-8 text-sm text-cinza">{texto}</p>;
}
export function Vazio({ titulo, texto, children }: { titulo: string; texto: string; children?: ReactNode }) {
  return <div className="flex flex-col items-start gap-3 rounded-[28px] bg-white p-8">
    <h2 className="text-xl font-bold">{titulo}</h2><p className="max-w-xl text-sm leading-relaxed text-cinza">{texto}</p>{children}
  </div>;
}
export function ErroDeCarga({ mensagem, aoTentar }: { mensagem: string; aoTentar: () => void }) {
  return <div className="flex flex-col items-start gap-4 rounded-[28px] bg-white p-8">
    <Aviso tipo="erro">{mensagem}</Aviso><Botao variante="claro" onClick={aoTentar}>Tentar de novo</Botao>
  </div>;
}

/** Número grande com legenda (visão geral). */
export function Numero({ valor, legenda, destaque }: { valor: string | number; legenda: string; destaque?: boolean }) {
  return <div className={`rounded-[22px] p-5 ${destaque ? "bg-azul-fundo" : "bg-white"}`}>
    <p className="text-3xl font-bold tracking-tight">{valor}</p><p className="mt-1 text-sm text-cinza">{legenda}</p>
  </div>;
}

/** Abas simples (filtros de lista). */
export function Abas<T extends string>({ opcoes, valor, aoMudar, rotulo }: { opcoes: { valor: T; nome: string; contagem?: number }[]; valor: T; aoMudar: (v: T) => void; rotulo: string }) {
  return <div role="tablist" aria-label={rotulo} className="mb-5 flex flex-wrap gap-2">
    {opcoes.map(o => <button key={o.valor} type="button" role="tab" aria-selected={o.valor === valor} onClick={() => aoMudar(o.valor)}
      className={`rounded-full px-4 py-2 text-sm font-bold ${o.valor === valor ? "bg-tinta text-white" : "bg-white text-cinza hover:text-tinta"}`}>
      {o.nome}{o.contagem ? <span className="ml-2 rounded-full bg-azul px-2 py-0.5 text-[11px] text-tinta">{o.contagem}</span> : null}
    </button>)}
  </div>;
}

/** Janela por cima da tela, para formulários. Fecha no Esc e no fundo. */
export function Janela({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  return <div role="dialog" aria-modal="true" aria-label={titulo} onKeyDown={e => { if (e.key === "Escape") aoFechar(); }}
    className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-tinta/40 p-4 md:p-10" onMouseDown={e => { if (e.target === e.currentTarget) aoFechar(); }}>
    <div className="w-full max-w-2xl rounded-[28px] bg-white p-6 md:p-8">
      <div className="mb-5 flex items-start justify-between gap-4"><h2 className="text-2xl font-bold">{titulo}</h2>
        <button type="button" onClick={aoFechar} aria-label="Fechar" className="rounded-full bg-suave px-3 py-1.5 text-sm font-bold text-cinza hover:text-tinta">Fechar</button></div>
      {children}
    </div>
  </div>;
}
