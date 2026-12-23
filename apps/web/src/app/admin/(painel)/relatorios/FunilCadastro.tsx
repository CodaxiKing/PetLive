"use client";

import { useEffect, useState } from "react";
import { numero } from "@/components/admin/Painel";
import { rpcAdmin } from "@/lib/admin/supabase";

type Funil = { dias: number; etapas: Record<string, number> };

const PERIODOS = [
  { dias: 7, rotulo: "Últimos 7 dias" },
  { dias: 30, rotulo: "Últimos 30 dias" },
  { dias: 90, rotulo: "Últimos 90 dias" },
];

/** Na ordem em que o tutor passa. As chaves vêm do app (src/lib/etapasCadastro.ts). */
const ETAPAS: [string, string][] = [
  ["boas_vindas", "Abriu o app pela primeira vez"],
  ["cadastro_iniciado", "Começou o cadastro"],
  ["cadastro_enviado", "Enviou o cadastro"],
  ["conta_pronta", "Entrou com a conta nova"],
  ["pet_aberto", "Abriu o cadastro do pet"],
  ["pet_salvo", "Salvou o primeiro pet"],
  ["primeiro_lembrete", "Criou o primeiro lembrete"],
];

/**
 * Onde as pessoas desistem no primeiro uso. Conta celulares, sem identificar
 * ninguém, e inclui quem desiste antes de ter conta.
 */
export function FunilCadastro() {
  const [dias, setDias] = useState(30);
  const [consulta, setConsulta] = useState<{ dias: number; dados?: Funil; erro?: string } | null>(null);

  useEffect(() => {
    let ativo = true;
    rpcAdmin<Funil>("admin_funil_cadastro", { p_dias: dias }).then(
      (dados) => { if (ativo) setConsulta({ dias, dados }); },
      (e: Error) => { if (ativo) setConsulta({ dias, erro: e.message }); },
    );
    return () => { ativo = false; };
  }, [dias]);

  const resultado = consulta?.dias === dias ? consulta : null;
  const etapas = resultado?.dados?.etapas ?? {};
  const antigas = etapas.conta_antiga ?? 0;
  // Quem entrou pelo Google e já tinha conta não desistiu: sai das três primeiras etapas.
  const linhas = ETAPAS.map(([chave, rotulo], i) => ({ chave, rotulo, total: Math.max((etapas[chave] ?? 0) - (i < 3 ? antigas : 0), 0) }));
  const topo = Math.max(...linhas.map((l) => l.total), 1);
  const perdas = linhas.map((l, i) => (i === 0 ? 0 : Math.max(linhas[i - 1].total - l.total, 0)));
  const maiorPerda = Math.max(...perdas);

  return (
    <section className="mt-4 min-w-0 admin-surface border border-borda bg-fundo shadow-sm p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold">Onde as pessoas desistem</h2>
          <p className="mt-0.5 text-xs text-cinza">Celulares em cada etapa, de abrir o app ao primeiro lembrete</p>
        </div>
        <label className="sr-only" htmlFor="periodo-funil-cadastro">Período do funil do cadastro</label>
        <select id="periodo-funil-cadastro" value={dias} onChange={(e) => setDias(Number(e.target.value))} className="h-10 rounded-full border border-[#DDE1E8] bg-fundo px-4 text-[13px] font-bold">
          {PERIODOS.map((p) => (
            <option key={p.dias} value={p.dias}>{p.rotulo}</option>
          ))}
        </select>
      </div>
      {!resultado ? (
        <p role="status" className="mt-3 text-sm text-cinza">Carregando dados…</p>
      ) : resultado.erro ? (
        <p role="alert" className="mt-3 rounded-2xl bg-perigo-fundo p-3 text-sm text-perigo">{resultado.erro}</p>
      ) : linhas.every((l) => l.total === 0) ? (
        <p className="mt-3 text-sm text-cinza">Ninguém abriu o app pela primeira vez neste período.</p>
      ) : (
        <>
          <ol className="mt-4 space-y-4">
            {linhas.map((l, i) => (
              <li key={l.chave}>
                <div className="flex flex-wrap justify-between gap-x-3 text-[13px]">
                  <span>{l.rotulo}</span>
                  <span className="font-semibold">
                    {numero(l.total)}
                    {perdas[i] ? (
                      <span className={perdas[i] === maiorPerda ? "ml-2 text-perigo" : "ml-2 font-normal text-cinza"}>
                        {numero(perdas[i])} {perdas[i] === 1 ? "parou" : "pararam"} antes{perdas[i] === maiorPerda ? " (maior perda)" : ""}
                      </span>
                    ) : null}
                  </span>
                </div>
                <div className="mt-1.5 h-3 rounded-full bg-suave">
                  <div className="h-3 rounded-full bg-azul" style={{ width: `${Math.max((l.total / topo) * 100, l.total ? 3 : 0)}%` }} />
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-[11px] leading-relaxed text-cinza">Contagem anônima e aproximada: cada celular soma uma vez por etapa, no dia em que passou por ela. {antigas ? `${numero(antigas)} ${antigas === 1 ? "celular entrou" : "celulares entraram"} em uma conta que já existia e não ${antigas === 1 ? "conta" : "contam"} como desistência.` : ""}</p>
        </>
      )}
    </section>
  );
}
