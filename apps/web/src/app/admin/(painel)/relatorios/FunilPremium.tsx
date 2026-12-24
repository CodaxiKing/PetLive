"use client";

import { useEffect, useState } from "react";
import { numero } from "@/components/admin/Painel";
import { rpcAdmin } from "@/lib/admin/supabase";

type Etapas = { bloqueios: number; paywall_visto: number; compra_iniciada: number; compra_concluida: number };
type Funil = { dias: number; origens: (Etapas & { origem: string })[]; total: Etapas };

const PERIODOS = [
  { dias: 7, rotulo: "Últimos 7 dias" },
  { dias: 30, rotulo: "Últimos 30 dias" },
  { dias: 90, rotulo: "Últimos 90 dias" },
];

/** Onde o tutor estava quando chegou ao Premium. Origem nova do app aparece com o próprio código. */
const ORIGENS: Record<string, string> = {
  pet: "Segundo pet",
  pet_leitura: "Pet só para leitura",
  guarda: "Guarda compartilhada",
  cartao_foto: "Cartão por foto",
  dossie: "Dossiê do veterinário",
  resumo_mes: "Resumo do mês",
  documentos: "Limite de documentos",
  carteirinha_pdf: "Carteirinha em PDF",
  viagem_pdf: "Checklist de viagem em PDF",
  qualidade_pdf: "Resumo para o veterinário",
  despesas: "Despesas",
  bordas: "Bordas da foto",
  perfil: "Perfil (sem bloqueio)",
};

/** Dos que viram o paywall, quantos concluíram a compra. */
function conversao(e: Etapas): string {
  if (!e.paywall_visto) return "—";
  return `${((e.compra_concluida / e.paywall_visto) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

/**
 * Funil do Premium por origem (BUSINESS.md 4.4): quem bateu num recurso do
 * Premium, viu o paywall, iniciou e concluiu a compra. Cada número é de
 * tutores diferentes no período, não de toques.
 */
export function FunilPremium() {
  const [dias, setDias] = useState(30);
  const [consulta, setConsulta] = useState<{ dias: number; dados?: Funil; erro?: string } | null>(null);

  useEffect(() => {
    let ativo = true;
    rpcAdmin<Funil>("admin_funil_premium", { p_dias: dias }).then(
      (dados) => { if (ativo) setConsulta({ dias, dados }); },
      (e: Error) => { if (ativo) setConsulta({ dias, erro: e.message }); },
    );
    return () => { ativo = false; };
  }, [dias]);

  const resultado = consulta?.dias === dias ? consulta : null;
  const dados = resultado?.dados;

  return (
    <section className="mt-4 min-w-0 admin-surface border border-borda bg-fundo shadow-sm p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold">Funil do Premium</h2>
          <p className="mt-0.5 text-xs text-cinza">Tutores diferentes em cada etapa, por onde chegaram ao Premium</p>
        </div>
        <label className="sr-only" htmlFor="periodo-funil-premium">Período do funil do Premium</label>
        <select id="periodo-funil-premium" value={dias} onChange={(e) => setDias(Number(e.target.value))} className="h-10 rounded-full border border-[#DDE1E8] bg-fundo px-4 text-[13px] font-bold">
          {PERIODOS.map((p) => (
            <option key={p.dias} value={p.dias}>{p.rotulo}</option>
          ))}
        </select>
      </div>
      {!resultado ? (
        <p role="status" className="mt-3 text-sm text-cinza">Carregando dados…</p>
      ) : resultado.erro ? (
        <p role="alert" className="mt-3 rounded-2xl bg-perigo-fundo p-3 text-sm text-perigo">{resultado.erro}</p>
      ) : !dados || dados.origens.length === 0 ? (
        <p className="mt-3 text-sm text-cinza">Nenhum tutor chegou ao Premium neste período.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="mt-3 w-full text-left text-[13px]">
            <thead className="text-[11px] font-bold uppercase tracking-wider text-[#6A7484]">
              <tr>
                <th className="py-2">Origem</th>
                <th className="py-2">Bloqueios</th>
                <th className="py-2">Viram o paywall</th>
                <th className="py-2">Iniciaram compra</th>
                <th className="py-2">Concluíram</th>
                <th className="py-2">Conversão</th>
              </tr>
            </thead>
            <tbody>
              {dados.origens.map((o) => (
                <tr key={o.origem} className="border-t border-[#EEF0F4]">
                  <td className="py-2.5 font-semibold">{ORIGENS[o.origem] ?? o.origem}</td>
                  <td className="py-2.5">{numero(o.bloqueios)}</td>
                  <td className="py-2.5">{numero(o.paywall_visto)}</td>
                  <td className="py-2.5">{numero(o.compra_iniciada)}</td>
                  <td className="py-2.5">{numero(o.compra_concluida)}</td>
                  <td className="py-2.5 font-semibold">{conversao(o)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-[#DDE1E8] font-bold">
                <th scope="row" className="py-2.5">Total</th>
                <td className="py-2.5">{numero(dados.total.bloqueios)}</td>
                <td className="py-2.5">{numero(dados.total.paywall_visto)}</td>
                <td className="py-2.5">{numero(dados.total.compra_iniciada)}</td>
                <td className="py-2.5">{numero(dados.total.compra_concluida)}</td>
                <td className="py-2.5">{conversao(dados.total)}</td>
              </tr>
            </tfoot>
          </table>
          <p className="mt-4 text-[11px] leading-relaxed text-cinza">Conversão: concluíram a compra, já confirmada pela loja, entre os que viram o paywall. O total conta cada tutor uma vez, mesmo que ele apareça em mais de uma origem.</p>
        </div>
      )}
    </section>
  );
}
