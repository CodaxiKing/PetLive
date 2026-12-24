"use client";

import { useEffect, useState } from "react";
import { numero } from "@/components/admin/Painel";
import { Erro } from "@/components/admin/Pecas";
import { baixarCsv, reais } from "@/lib/admin/dinheiro";
import { rpcAdmin } from "@/lib/admin/supabase";

type Mes = { mes: string; total: number; premium: number; comissao_produtos: number; comissao_servicos: number; pagamentos: number };

const mesLongo = (chave: string) => new Date(`${chave}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

/** Fechamento mês a mês por origem, já com os reembolsos descontados. As comissões entram com o marketplace. */
export function HistoricoMensal({ vez }: { vez: number }) {
  const [meses, setMeses] = useState<Mes[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    rpcAdmin<{ por_mes: Mes[] }>("admin_faturamento", { p_meses: 24 }).then(
      (d) => { if (vivo) { setMeses(d.por_mes); setErro(null); } },
      (e: Error) => { if (vivo) setErro(e.message); },
    );
    return () => { vivo = false; };
  }, [vez]);

  if (erro) return <div className="mt-4"><Erro>Não foi possível ler o fechamento por mês. {erro}</Erro></div>;
  if (!meses) return null;
  // Do mais novo ao mais antigo, sem os meses anteriores ao primeiro lançamento.
  const primeiro = meses.findIndex((m) => m.total !== 0 || m.pagamentos > 0);
  const linhas = primeiro < 0 ? [] : meses.slice(primeiro).reverse();
  const maior = Math.max(1, ...linhas.map((m) => m.total));

  function exportar() {
    baixarCsv("petlive-fechamento", [
      ["Mês", "Total", "Premium", "Comissão de produtos", "Comissão de serviços", "Pagamentos"],
      ...linhas.map((m) => [m.mes, m.total / 100, m.premium / 100, m.comissao_produtos / 100, m.comissao_servicos / 100, m.pagamentos]),
    ]);
  }

  return (
    <section className="admin-bloco mt-4" aria-labelledby="titulo-meses">
      <div className="admin-bloco-titulo">
        <h2 id="titulo-meses">Fechamento por mês</h2>
        {linhas.length ? <button type="button" className="admin-botao" onClick={exportar}>Exportar CSV</button> : <span>Últimos 24 meses</span>}
      </div>
      {!linhas.length ? <p className="admin-vazio"><b>Nenhum mês com receita ainda</b>O primeiro fechamento aparece quando o Premium vender.</p> : (
        <div className="admin-tabela">
          <table>
            <thead><tr><th scope="col">Mês</th><th scope="col" className="w-[28%]"><span className="sr-only">Comparação</span></th><th scope="col" className="num">Premium</th><th scope="col" className="num">Comissões</th><th scope="col" className="num">Cobranças</th><th scope="col" className="num">Total</th></tr></thead>
            <tbody>
              {linhas.map((m) => (
                <tr key={m.mes}>
                  <td className="font-semibold first-letter:uppercase">{mesLongo(m.mes)}</td>
                  <td><i aria-hidden="true" className="admin-cor-entra block h-2 rounded-r" style={{ width: `${Math.max(0, (m.total / maior) * 100)}%` }} /></td>
                  <td className="num">{reais(m.premium)}</td>
                  <td className="num">{reais(m.comissao_produtos + m.comissao_servicos)}</td>
                  <td className="num">{numero(m.pagamentos)}</td>
                  <td className="num font-bold">{reais(m.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
