"use client";

import { useEffect, useState } from "react";
import { numero } from "@/components/admin/Painel";
import { rpcAdmin } from "@/lib/admin/supabase";

type Uso = {
  dias: number;
  aberturas: number;
  tutores: number;
  opcoes: Record<string, number>;
  segundos_ate_ligar: number | null;
};

// Na ordem em que aparecem na tela do SOS.
const OPCOES: [chave: string, rotulo: string][] = [
  ["ligar_clinica", "Ligar para a clínica"],
  ["rota", "Rota até a clínica"],
  ["clinica_ver", "Ficha da clínica"],
  ["bairro", "Buscar pelo bairro"],
  ["levar_clinica", "Vou levar à clínica"],
  ["aviso_chegada", "Avisos de chegada enviados"],
  ["triagem", "Ele precisa de clínica?"],
  ["primeiros_socorros", "Primeiros socorros"],
  ["intoxicacao", "O que intoxica"],
  ["achei", "Achei um pet"],
  ["ligar_veterinario", "Ligar para o veterinário"],
];

/** Uso do SOS por opção (30 dias): aberturas e quantas vezes cada opção foi tocada. */
export function UsoSos() {
  const [uso, setUso] = useState<Uso | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    rpcAdmin<Uso>("admin_sos_uso", { p_dias: 30 }).then(setUso, (e: Error) => setErro(e.message));
  }, []);
  if (erro) return <section className="admin-bloco"><h2>SOS por opção</h2><p className="text-xs text-cinza">Não deu para carregar: {erro}</p></section>;
  if (!uso) return <section className="admin-bloco"><h2>SOS por opção</h2><p className="text-xs text-cinza">Carregando…</p></section>;
  const maior = Math.max(1, ...OPCOES.map(([c]) => uso.opcoes[c] ?? 0));
  return (
    <section className="admin-bloco">
      <h2>SOS por opção ({uso.dias} dias)</h2>
      <div className="flex flex-wrap gap-6">
        <div><b className="text-2xl">{numero(uso.aberturas)}</b><p className="text-xs text-cinza">vezes que o SOS foi aberto</p></div>
        <div><b className="text-2xl">{numero(uso.tutores)}</b><p className="text-xs text-cinza">tutores diferentes</p></div>
        <div><b className="text-2xl">{uso.segundos_ate_ligar == null ? "—" : `${Math.round(uso.segundos_ate_ligar)} s`}</b><p className="text-xs text-cinza">mediana até ligar</p></div>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
        {OPCOES.map(([chave, rotulo]) => {
          const n = uso.opcoes[chave] ?? 0;
          return (
            <li key={chave} className="rounded-2xl bg-suave px-3 py-2.5">
              <p className="truncate text-[12px] text-cinza" title={rotulo}>{rotulo}</p>
              <b className="text-lg">{numero(n)}</b>
              <div className="mt-1 h-1.5 rounded-full bg-white" aria-hidden="true">
                <div className="h-1.5 rounded-full bg-perigo" style={{ width: `${(n / maior) * 100}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[11px] text-cinza">Ficha, bairro, Vou levar, triagem, primeiros socorros, intoxicação e Achei contam a partir desta versão do app.</p>
    </section>
  );
}
