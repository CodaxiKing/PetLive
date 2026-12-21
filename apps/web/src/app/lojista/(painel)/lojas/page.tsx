"use client";
// Minhas lojas: todas as unidades da conta lado a lado, com os números de cada uma.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLojaPainel } from "@/components/lojista/PainelLojista";
import { Cabecalho, Carregando, ErroDeCarga, Etiqueta, Numero, Vazio } from "@/components/lojista/ui";
import { PAPEL_LOJA, STATUS_LOJA, TIPO_LOJA } from "@/lib/lojista/acesso";
import { reais } from "@/lib/lojista/formato";
import { carregarResumo, mensagemDoErro, type Resumo } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";

type Estado = { tipo: "carregando" } | { tipo: "erro"; mensagem: string } | { tipo: "pronto"; resumo: Resumo };

export default function MinhasLojas() {
  const { recursos, conta, selecionar, loja } = useLojaPainel();
  const [estado, setEstado] = useState<Estado>({ tipo: "carregando" });
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let vivo = true;
    void (async () => {
      await Promise.resolve();
      if (!vivo) return;
      setEstado({ tipo: "carregando" });
      try {
        const resumo = await carregarResumo(supabaseLojista());
        if (vivo) setEstado({ tipo: "pronto", resumo });
      } catch (e) { if (vivo) setEstado({ tipo: "erro", mensagem: mensagemDoErro(e, "Não foi possível carregar suas lojas.") }); }
    })();
    return () => { vivo = false; };
  }, [tentativa]);

  const nova = recursos.novaLoja ? <Link href="/lojista/lojas/nova" className="rounded-full bg-tinta px-5 py-2.5 text-sm font-bold text-white">Cadastrar loja</Link> : null;
  if (estado.tipo === "carregando") return <><Cabecalho sobre="Minhas lojas" titulo="Todas as unidades">{nova}</Cabecalho><Carregando /></>;
  if (estado.tipo === "erro") return <><Cabecalho sobre="Minhas lojas" titulo="Todas as unidades">{nova}</Cabecalho><ErroDeCarga mensagem={estado.mensagem} aoTentar={() => setTentativa(n => n + 1)} /></>;
  const { lojas, total } = estado.resumo;
  // A soma do faturamento só faz sentido quando a pessoa vê o valor de todas as lojas.
  const veValores = lojas.length > 0 && lojas.every(l => l.numeros.faturamento_30d_cents !== null);
  return <>
    <Cabecalho sobre="Minhas lojas" titulo="Todas as unidades">
      <button onClick={() => setTentativa(n => n + 1)} className="rounded-full bg-white px-5 py-2.5 text-sm font-bold">Atualizar</button>{nova}
    </Cabecalho>
    {lojas.length === 0 ? <Vazio titulo="Nenhuma loja ainda" texto="Cadastre a primeira unidade. As outras entram depois, na mesma conta.">{nova}</Vazio> : <>
      {recursos.consolidado ? <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Numero valor={total.aguardando} legenda="Aguardando resposta, em todas" destaque={total.aguardando > 0} />
        <Numero valor={total.abertos} legenda="Em atendimento" />
        <Numero valor={total.concluidos_30d} legenda="Concluídos em 30 dias" />
        {veValores ? <Numero valor={reais(total.faturamento_30d_cents)} legenda="Valor dos concluídos em 30 dias" /> : <Numero valor={total.hoje} legenda="Reservas de hoje" />}
      </div> : null}
      <div className="overflow-x-auto rounded-[28px] bg-white p-2 md:p-4">
        <table className="w-full min-w-[720px] text-left text-sm">
          <caption className="sr-only">Lojas da conta e seus números</caption>
          <thead><tr className="text-xs text-cinza">{["Loja", "Situação", "Aguardando", "Em atendimento", "Concluídos (30 dias)", "Valor (30 dias)", "Nota", ""].map(c => <th key={c} scope="col" className="px-3 py-3 font-semibold">{c}</th>)}</tr></thead>
          <tbody>{lojas.map(l => <tr key={l.id} className={`border-t border-borda ${loja?.id === l.id ? "bg-azul-fundo/50" : ""}`}>
            <th scope="row" className="px-3 py-3 font-normal"><p className="font-bold">{l.name}</p><p className="text-xs text-cinza">{TIPO_LOJA[l.kind]}{l.city ? ` · ${l.city}` : ""} · {PAPEL_LOJA[l.role]}</p></th>
            <td className="px-3 py-3"><Etiqueta tipo={l.status === "aprovada" ? "ok" : l.status === "recusada" || l.status === "suspensa" ? "erro" : "alerta"}>{STATUS_LOJA[l.status]}</Etiqueta></td>
            <td className={`px-3 py-3 ${l.numeros.aguardando > 0 ? "font-bold text-amarelo-texto" : ""}`}>{l.numeros.aguardando}</td>
            <td className="px-3 py-3">{l.numeros.abertos}</td>
            <td className="px-3 py-3">{l.numeros.concluidos_30d}</td>
            <td className="px-3 py-3">{l.numeros.faturamento_30d_cents === null ? "—" : reais(l.numeros.faturamento_30d_cents)}</td>
            <td className="px-3 py-3">{l.rating_count > 0 ? `${String(l.rating_avg).replace(".", ",")} (${l.rating_count})` : "—"}</td>
            <td className="px-3 py-3 text-right"><Link href="/lojista" onClick={() => selecionar(l.id)} className="font-bold underline">Abrir</Link></td>
          </tr>)}</tbody>
        </table>
      </div>
      {!recursos.novaLoja ? <p className="mt-4 text-xs text-cinza">{conta.porte === "rede" ? `Esta conta chegou ao limite de ${conta.limite_lojas} lojas.` : "Para cadastrar outra loja, mude o modelo de negócio em Minha conta."}</p> : null}
    </>}
  </>;
}
