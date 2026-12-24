"use client";

import { useEffect, useState } from "react";
import { numero } from "@/components/admin/Painel";
import { Erro, Segmentos } from "@/components/admin/Pecas";
import { LOJAS, reais } from "@/lib/admin/dinheiro";
import { rpcAdmin } from "@/lib/admin/supabase";

type Grupo = "" | "entradas" | "estornos" | "falhas" | "saidas" | "testes";
type Item = { id: string; grupo: Exclude<Grupo, "">; tipo: string; valor: number | null; descricao: string | null; ciclo: string | null; motivo: string | null; provedor: string | null; tutor: string | null; quando: string };
type Extrato = { total: number; pagina: number; por_pagina: number; grupos: Record<Exclude<Grupo, "">, number>; itens: Item[] };

const TIPOS: Record<string, { rotulo: string; cor: string }> = {
  cobranca: { rotulo: "Recebido", cor: "#2f8f5b" },
  reembolso: { rotulo: "Devolvido", cor: "#c62828" },
  falhou: { rotulo: "Cobrança recusada", cor: "#c62828" },
  cancelou: { rotulo: "Agendou o cancelamento", cor: "#b7791f" },
  desistiu_cancelar: { rotulo: "Desistiu de cancelar", cor: "#2f8f5b" },
  encerrou: { rotulo: "Saiu", cor: "#8a93a3" },
  teste_iniciado: { rotulo: "Começou o teste grátis", cor: "#2b7fb0" },
};

/** Extrato do período: cada cobrança, reembolso, falha e saída, do mais novo ao mais antigo. */
export function Movimentos({ dias, vez }: { dias: number; vez: number }) {
  const [grupo, setGrupo] = useState<Grupo>("");
  const [pagina, setPagina] = useState(0);
  const [periodo, setPeriodo] = useState(dias);
  const [dados, setDados] = useState<Extrato | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  // Trocou o período: volta para a primeira página.
  if (periodo !== dias) { setPeriodo(dias); setPagina(0); }

  useEffect(() => {
    let vivo = true;
    rpcAdmin<Extrato>("admin_movimentos", { p_dias: dias, p_grupo: grupo || null, p_pagina: pagina }).then(
      (d) => { if (vivo) { setDados(d); setErro(null); } },
      (e: Error) => { if (vivo) setErro(e.message); },
    );
    return () => { vivo = false; };
  }, [dias, grupo, pagina, vez, tentativa]);

  const g = dados?.grupos;
  const opcoes: { valor: Grupo; rotulo: string; n?: number }[] = [
    { valor: "", rotulo: "Tudo" },
    { valor: "entradas", rotulo: "Recebidos", n: g?.entradas },
    { valor: "falhas", rotulo: "Recusados", n: g?.falhas },
    { valor: "estornos", rotulo: "Devolvidos", n: g?.estornos },
    { valor: "saidas", rotulo: "Cancelamentos", n: g?.saidas },
    { valor: "testes", rotulo: "Testes grátis", n: g?.testes },
  ];
  const paginas = Math.max(1, Math.ceil((dados?.total ?? 0) / (dados?.por_pagina ?? 20)));

  return (
    <section className="admin-bloco mt-4" aria-labelledby="titulo-extrato">
      <div className="admin-bloco-titulo flex-wrap">
        <h2 id="titulo-extrato">Extrato</h2>
        <Segmentos rotulo="Mostrar no extrato" valor={grupo} opcoes={opcoes} aoMudar={(v) => { setGrupo(v); setPagina(0); }} />
      </div>
      {erro ? <Erro tentar={() => setTentativa((t) => t + 1)}>Não foi possível ler o extrato. {erro}</Erro> : null}
      {dados && !dados.itens.length ? (
        <p className="admin-vazio"><b>Nada por aqui neste período</b>Escolha um período maior ou outro tipo de movimento.</p>
      ) : dados ? (
        <>
          <div className="admin-tabela">
            <table>
              <thead><tr><th scope="col">Quando</th><th scope="col">Movimento</th><th scope="col">Tutor</th><th scope="col">Loja</th><th scope="col" className="num">Valor</th></tr></thead>
              <tbody>
                {dados.itens.map((i) => {
                  const tipo = TIPOS[i.tipo] ?? { rotulo: i.tipo, cor: "#8a93a3" };
                  const dinheiro = i.tipo === "cobranca" || i.tipo === "reembolso";
                  return (
                    <tr key={i.id}>
                      <td className="whitespace-nowrap text-cinza">{new Date(i.quando).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
                      <td>
                        <span className="admin-situacao"><i style={{ background: tipo.cor }} aria-hidden="true" />{tipo.rotulo}</span>
                        <p className="pl-[17px] text-xs text-cinza">{i.descricao ?? i.motivo ?? (i.ciclo ? `Premium ${i.ciclo}` : "")}</p>
                      </td>
                      <td>{i.tutor ?? <span className="text-cinza">Conta apagada</span>}</td>
                      <td className="text-cinza">{LOJAS[i.provedor ?? ""] ?? "Não informada"}</td>
                      {/* Só o que mexeu no caixa ganha peso; o resto mostra o preço do plano. */}
                      <td className={`num ${i.tipo === "reembolso" ? "font-bold text-perigo" : dinheiro ? "font-bold" : "text-cinza"}`}>
                        {i.valor === null ? "Sem cobrança" : dinheiro ? reais(i.valor) : `${reais(i.valor)}${i.ciclo === "anual" ? "/ano" : "/mês"}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <nav className="admin-paginas" aria-label="Páginas do extrato">
            <span>{numero(dados.total)} {dados.total === 1 ? "movimento" : "movimentos"}, página {pagina + 1} de {paginas}</span>
            <div>
              <button type="button" className="admin-botao" disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)}>Anterior</button>
              <button type="button" className="admin-botao" disabled={pagina + 1 >= paginas} onClick={() => setPagina((p) => p + 1)}>Próxima</button>
            </div>
          </nav>
        </>
      ) : erro ? null : <p role="status" className="admin-vazio">Carregando o extrato…</p>}
    </section>
  );
}
