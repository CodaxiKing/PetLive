"use client";

import { useCallback, useEffect, useState } from "react";
import { Cabecalho, haQuanto, numero } from "@/components/admin/Painel";
import { rpcAdmin } from "@/lib/admin/supabase";

type Pet = { nome: string; especie: string; raca: string | null; nascimento: string | null; em_memoria: boolean; criado_em: string };
type Assinatura = {
  status: string;
  ciclo: string;
  provedor: string;
  forma_pagamento: string | null;
  valor_centavos: number | null;
  periodo_fim: string;
};
type Conta = {
  id: string;
  nome: string;
  email: string;
  plano: string;
  criado_em: string;
  ultimo_login: string | null;
  ultimo_uso: string | null;
  situacao: "ativa" | "inativa" | "suspensa";
  pagando: boolean;
  cortesia_ate: string | null;
  pets: Pet[];
  assinatura: Assinatura | null;
};
type Resposta = {
  resumo: { total: number; ativas: number; inativas: number; suspensas: number; pagantes: number; cortesia: number; sem_pet: number; pets: number };
  contas: Conta[];
};

const FILTROS: [valor: string, rotulo: string][] = [
  ["todas", "Todas"],
  ["ativas", "Ativas"],
  ["inativas", "Inativas"],
  ["pagantes", "Pagantes"],
  ["cortesia", "Premium sem pagar"],
  ["gratis", "Grátis"],
  ["suspensas", "Suspensas"],
  ["sem_pet", "Sem pet"],
];

const STATUS: Record<string, string> = {
  em_teste: "Em teste",
  ativa: "Em dia",
  pagamento_falhou: "Pagamento falhou",
  cancelando: "Cancelando",
  cancelada: "Cancelada",
  expirada: "Expirada",
};
const PROVEDOR: Record<string, string> = { asaas: "Site (Asaas)", google_play: "Google Play", app_store: "App Store" };
const SITUACAO: Record<Conta["situacao"], { rotulo: string; classe: string }> = {
  ativa: { rotulo: "Ativa", classe: "bg-verde-fundo text-verde-texto" },
  inativa: { rotulo: "Inativa", classe: "bg-amarelo-fundo" },
  suspensa: { rotulo: "Suspensa", classe: "bg-perigo-fundo text-perigo" },
};

const data = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");
const valor = (a: Assinatura) =>
  a.valor_centavos == null ? "—" : a.valor_centavos === 0 ? "sem cobrança ainda" : `${(a.valor_centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}/${a.ciclo === "anual" ? "ano" : "mês"}`;
const ultimoAcesso = (c: Conta) => {
  const datas = [c.ultimo_uso, c.ultimo_login].filter(Boolean) as string[];
  return datas.sort().at(-1) ?? null;
};
const idade = (nascimento: string | null) => {
  if (!nascimento) return null;
  const meses = Math.floor((Date.now() - new Date(nascimento).getTime()) / (30.44 * 86_400_000));
  return meses < 12 ? `${meses} m` : `${Math.floor(meses / 12)} a`;
};

function csv(contas: Conta[]): string {
  const campo = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const cabecalho = ["Nome", "E-mail", "Situação", "Plano", "Pagando", "Cortesia até", "Assinatura", "Provedor", "Valor", "Fim do período", "Pets", "Desde", "Último acesso"];
  const corpo = contas.map((c) =>
    [
      c.nome, c.email, SITUACAO[c.situacao].rotulo, c.plano === "premium" ? "Premium" : "Grátis", c.pagando ? "sim" : "não", c.cortesia_ate ? data(c.cortesia_ate) : "",
      c.assinatura ? STATUS[c.assinatura.status] ?? c.assinatura.status : "", c.assinatura ? PROVEDOR[c.assinatura.provedor] ?? c.assinatura.provedor : "",
      c.assinatura ? valor(c.assinatura) : "", c.assinatura ? data(c.assinatura.periodo_fim) : "",
      c.pets.map((p) => p.nome).join(", "), data(c.criado_em), data(ultimoAcesso(c)),
    ].map((v) => campo(String(v))).join(";"),
  );
  return "\uFEFF" + [cabecalho.join(";"), ...corpo].join("\n");
}

/**
 * Contas: todas as contas com pets, plano, assinatura e situação. Ativa = abriu
 * o app nos últimos 30 dias; inativa = não abriu; suspensa = bloqueada no painel.
 */
export default function Contas() {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("todas");
  const [dados, setDados] = useState<Resposta | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);

  const carregar = useCallback((termo: string, f: string) => {
    setCarregando(true);
    rpcAdmin<Resposta>("admin_contas", { p_busca: termo || null, p_filtro: f, p_limite: 2000 }).then(
      (r) => {
        setDados(r);
        setErro(null);
        setCarregando(false);
      },
      (e: Error) => {
        setErro(e.message);
        setCarregando(false);
      },
    );
  }, []);

  useEffect(() => {
    const t = setTimeout(() => carregar(busca.trim(), filtro), 350);
    return () => clearTimeout(t);
  }, [busca, filtro, carregar]);

  function exportar() {
    if (!dados) return;
    const url = URL.createObjectURL(new Blob([csv(dados.contas)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `petlive-contas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const resumo = dados?.resumo;
  const contas = dados?.contas ?? [];

  return (
    <>
      <Cabecalho titulo="Contas" subtitulo="Todas as contas, pets, plano e se a conta está ativa">
        <button onClick={exportar} disabled={!dados} className="h-10 rounded-full border border-[#DDE1E8] bg-fundo px-5 text-[13px] font-bold disabled:opacity-50">
          Exportar CSV
        </button>
        <label className="flex h-10 w-72 items-center gap-2 rounded-full bg-fundo px-4">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6A7484" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          <span className="sr-only">Buscar conta</span>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome, e-mail ou pet" className="w-full bg-transparent text-[13px] outline-none" />
        </label>
      </Cabecalho>

      {erro ? <p className="mb-3 rounded-2xl bg-perigo-fundo p-3 text-sm text-perigo">{erro}</p> : null}

      {resumo ? (
        <div className="mb-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-7">
          {[
            ["Contas", resumo.total],
            ["Ativas (30 dias)", resumo.ativas],
            ["Inativas", resumo.inativas],
            ["Pagantes", resumo.pagantes],
            ["Premium sem pagar", resumo.cortesia],
            ["Suspensas", resumo.suspensas],
            ["Pets cadastrados", resumo.pets],
          ].map(([rotulo, n]) => (
            <div key={rotulo} className="admin-kpi">
              <p className="admin-kpi-rotulo">{rotulo}</p>
              <p className="mt-1 text-[26px] font-bold tracking-tight">{numero(n as number)}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar contas">
        {FILTROS.map(([valorFiltro, rotulo]) => (
          <button
            key={valorFiltro}
            onClick={() => setFiltro(valorFiltro)}
            aria-pressed={filtro === valorFiltro}
            className={`h-9 rounded-full px-4 text-[13px] font-bold ${filtro === valorFiltro ? "bg-tinta text-white" : "border border-[#DDE1E8] bg-fundo"}`}
          >
            {rotulo}
          </button>
        ))}
      </div>

      <section className="overflow-x-auto admin-surface border border-borda bg-fundo shadow-sm">
        <table className="w-full min-w-[960px] text-left text-[13px]">
          <thead className="text-[11px] font-bold uppercase tracking-wider text-[#6A7484]">
            <tr>
              <th className="px-5 py-3">Conta</th>
              <th className="px-3 py-3">Situação</th>
              <th className="px-3 py-3">Plano</th>
              <th className="px-3 py-3">Assinatura</th>
              <th className="px-3 py-3">Pets</th>
              <th className="px-3 py-3">Desde</th>
              <th className="px-3 py-3">Último acesso</th>
            </tr>
          </thead>
          <tbody>
            {carregando && !dados ? (
              <tr><td colSpan={7} className="px-5 py-6 text-cinza">Carregando…</td></tr>
            ) : contas.length === 0 ? (
              <tr><td colSpan={7} className="px-5 py-6 text-cinza">Nenhuma conta encontrada.</td></tr>
            ) : (
              contas.map((c) => {
                const situacao = SITUACAO[c.situacao];
                const expandida = aberta === c.id;
                return [
                  <tr
                    key={c.id}
                    onClick={() => setAberta(expandida ? null : c.id)}
                    aria-expanded={expandida}
                    className={`cursor-pointer border-t border-[#EEF0F4] hover:bg-suave ${expandida ? "bg-azul-fundo" : ""}`}
                  >
                    <td className="px-5 py-3">
                      <p className="max-w-56 truncate font-semibold">{c.nome}</p>
                      <p className="max-w-56 truncate text-xs text-cinza">{c.email}</p>
                    </td>
                    <td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${situacao.classe}`}>{situacao.rotulo}</span></td>
                    <td className="px-3 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${c.plano === "premium" ? "bg-roxo-fundo text-roxo-texto" : "bg-suave"}`}>
                        {c.plano === "premium" ? "Premium" : "Grátis"}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      {c.assinatura ? (
                        <>
                          <p className={`font-semibold ${c.assinatura.status === "pagamento_falhou" ? "text-perigo" : ""}`}>{STATUS[c.assinatura.status] ?? c.assinatura.status}</p>
                          <p className="text-xs text-cinza">{valor(c.assinatura)} · até {data(c.assinatura.periodo_fim)}</p>
                        </>
                      ) : c.cortesia_ate ? (
                        <span className="text-cinza">Cortesia até {data(c.cortesia_ate)}</span>
                      ) : (
                        <span className="text-cinza">Nunca pagou</span>
                      )}
                    </td>
                    <td className="max-w-48 px-3 py-3">
                      <p className="font-semibold">{c.pets.length}</p>
                      <p className="truncate text-xs text-cinza">{c.pets.map((p) => p.nome).join(", ") || "Sem pet"}</p>
                    </td>
                    <td className="px-3 py-3 text-cinza">{data(c.criado_em)}</td>
                    <td className="px-3 py-3 text-cinza">{haQuanto(ultimoAcesso(c))}</td>
                  </tr>,
                  expandida ? (
                    <tr key={`${c.id}-ficha`} className="bg-azul-fundo/40">
                      <td colSpan={7} className="px-5 pb-5 pt-1">
                        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
                          <dl className="space-y-1.5 text-[13px]">
                            {[
                              ["Situação", `${situacao.rotulo}${c.situacao === "inativa" ? " (não abre o app há mais de 30 dias)" : ""}`],
                              ["Pagando agora", c.pagando ? "Sim" : "Não"],
                              ["Premium cortesia", c.cortesia_ate ? `até ${data(c.cortesia_ate)}` : c.plano === "premium" && !c.pagando ? "Sem prazo definido" : "Não"],
                              ["Forma de pagamento", c.assinatura ? (c.assinatura.forma_pagamento === "pix" ? "Pix" : c.assinatura.forma_pagamento === "cartao" ? "Cartão" : c.assinatura.forma_pagamento === "loja_apps" ? "Loja de apps" : "—") : "—"],
                              ["Onde assinou", c.assinatura ? PROVEDOR[c.assinatura.provedor] ?? c.assinatura.provedor : "—"],
                              ["Último uso do app", data(c.ultimo_uso)],
                              ["Último login", data(c.ultimo_login)],
                            ].map(([rotulo, v]) => (
                              <div key={rotulo} className="flex justify-between gap-4 rounded-xl bg-fundo px-3 py-2">
                                <dt className="text-cinza">{rotulo}</dt>
                                <dd className="text-right font-semibold">{v}</dd>
                              </div>
                            ))}
                          </dl>
                          <div>
                            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6A7484]">Pets ({c.pets.length})</p>
                            {c.pets.length ? (
                              <ul className="grid gap-1.5 sm:grid-cols-2">
                                {c.pets.map((p, i) => (
                                  <li key={`${p.nome}-${i}`} className="rounded-xl bg-fundo px-3 py-2">
                                    <p className="font-semibold">{p.nome}{p.em_memoria ? <span className="ml-1 text-xs font-normal text-cinza">(em memória)</span> : null}</p>
                                    <p className="text-xs text-cinza">
                                      {[p.especie === "gato" ? "Gato" : "Cão", p.raca, idade(p.nascimento), `cadastrado em ${data(p.criado_em)}`].filter(Boolean).join(" · ")}
                                    </p>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-cinza">Nenhum pet cadastrado.</p>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : null,
                ];
              })
            )}
          </tbody>
        </table>
      </section>
      {dados && contas.length >= 2000 ? <p className="mt-2 text-xs text-cinza">Mostrando as 2.000 contas mais recentes. Use a busca para achar as outras.</p> : null}
    </>
  );
}
