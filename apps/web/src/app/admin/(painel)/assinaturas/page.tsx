"use client";

import { Fragment, useEffect, useState } from "react";
import { Cabecalho, numero, useAdmin } from "@/components/admin/Painel";
import { Erro, Esqueleto, Segmentos, SITUACOES, Situacao } from "@/components/admin/Pecas";
import { LOJAS, reais } from "@/lib/admin/dinheiro";
import { rpcAdmin } from "@/lib/admin/supabase";

type Contrato = {
  id: string; tutor_id: string; nome: string; email: string; plano: string; ciclo: string; provedor: string; status: string; status_registrado: string;
  periodo_inicio: string; periodo_fim: string; forma_pagamento: string | null; valor_centavos: number | null; sandbox: boolean; cancelamento_motivo: string | null;
};
type Resposta = {
  total: number; pagina: number; por_pagina: number;
  resumo: { ativas: number; em_teste: number; pagamento_falhou: number; cancelando: number; canceladas: number; expiradas: number };
  mensal: { ativas: number; pagamento_falhou: number; cancelando: number };
  compras_de_teste: number;
  itens: Contrato[];
};
const PAGAMENTOS: Record<string, string> = { pix: "Pix", cartao: "Cartão", loja_apps: "Loja de aplicativos" };
const data = (v: string) => new Date(v).toLocaleDateString("pt-BR");
/** O que a data do fim do período quer dizer em cada situação. */
const FIM: Record<string, string> = { ativa: "Renova em", em_teste: "Teste até", pagamento_falhou: "Acesso até", cancelando: "Sai em", cancelada: "Saiu em", expirada: "Venceu em" };
const preco = (c: Contrato) => (c.valor_centavos ? `${reais(c.valor_centavos)}${c.ciclo === "anual" ? "/ano" : "/mês"}` : c.status === "em_teste" ? "Grátis no teste" : "Não informado");

export default function Assinaturas() {
  const admin = useAdmin();
  return ["super", "financeiro", "leitura"].includes(admin.papel) ? <Lista /> : <Erro>Sua função não permite consultar assinaturas.</Erro>;
}

function Lista() {
  // O Financeiro abre esta tela já na situação tocada (?status=...).
  const [status, setStatus] = useState(() => {
    const pedido = typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("status") ?? "";
    return pedido in SITUACOES ? pedido : "";
  });
  const [busca, setBusca] = useState("");
  const [ciclo, setCiclo] = useState("");
  const [provedor, setProvedor] = useState("");
  const [pagina, setPagina] = useState(0);
  const [repetir, setRepetir] = useState(0);
  const [consulta, setConsulta] = useState<{ chave: string; dados?: Resposta; erro?: string } | null>(null);
  const [ultimos, setUltimos] = useState<Resposta | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const chave = JSON.stringify([busca.trim(), status, ciclo, provedor, pagina, repetir]);

  useEffect(() => {
    let ativo = true;
    const timer = setTimeout(() => {
      rpcAdmin<Resposta>("admin_assinaturas", { p_busca: busca.trim() || null, p_status: status || null, p_ciclo: ciclo || null, p_provedor: provedor || null, p_pagina: pagina }).then(
        (dados) => { if (ativo) { setConsulta({ chave, dados }); setUltimos(dados); } },
        (e: Error) => { if (ativo) setConsulta({ chave, erro: e.message }); },
      );
    }, 300);
    return () => { ativo = false; clearTimeout(timer); };
  }, [busca, status, ciclo, provedor, pagina, chave]);

  const carregando = consulta?.chave !== chave;
  const erro = carregando ? null : consulta?.erro;
  const dados = ultimos;
  const r = dados?.resumo;
  function mudar(acao: () => void) { acao(); setPagina(0); setAberto(null); }
  function irPara(p: number) { setPagina(p); setAberto(null); }
  const paginas = Math.max(1, Math.ceil((dados?.total ?? 0) / (dados?.por_pagina ?? 25)));
  const filtrado = Boolean(busca.trim() || status || ciclo || provedor);

  return (
    <>
      <Cabecalho titulo="Assinaturas" subtitulo="Quem paga, quem está em teste e quem está de saída">
        <button type="button" className="admin-botao" onClick={() => setRepetir((n) => n + 1)}>Atualizar</button>
      </Cabecalho>

      {dados ? (
        <section className="admin-bloco" aria-label="Valor das assinaturas por mês">
          <div className="admin-destaque" style={{ marginBottom: 0 }}>
            <div>
              <h2>Ativo agora, por mês</h2>
              <strong>{reais(dados.mensal.ativas)}</strong>
              <p>{numero(r?.ativas)} {r?.ativas === 1 ? "assinante pagando" : "assinantes pagando"}. O plano anual conta dividido por 12.</p>
            </div>
            <dl>
              <div><dt>Em risco, pagamento falhou</dt><dd>{reais(dados.mensal.pagamento_falhou)}</dd></div>
              <div><dt>De saída, já cancelou</dt><dd>{reais(dados.mensal.cancelando)}</dd></div>
              <div><dt>Em teste grátis</dt><dd>{numero(r?.em_teste)}</dd></div>
            </dl>
          </div>
        </section>
      ) : erro ? null : <Esqueleto linhas={3} />}

      <section className="admin-bloco" aria-label="Lista de assinaturas">
        <Segmentos
          rotulo="Situação"
          valor={status}
          aoMudar={(v) => mudar(() => setStatus(v))}
          opcoes={[
            { valor: "", rotulo: "Todas" },
            { valor: "ativa", rotulo: "Ativas", n: r?.ativas },
            { valor: "em_teste", rotulo: "Em teste", n: r?.em_teste },
            { valor: "pagamento_falhou", rotulo: "Pagamento falhou", n: r?.pagamento_falhou },
            { valor: "cancelando", rotulo: "De saída", n: r?.cancelando },
            { valor: "cancelada", rotulo: "Canceladas", n: r?.canceladas },
            { valor: "expirada", rotulo: "Expiradas", n: r?.expiradas },
          ]}
        />
        <form onSubmit={(e) => e.preventDefault()} className="mb-4 mt-4 flex flex-wrap gap-3" aria-label="Filtrar assinaturas">
          <label className="min-w-[220px] flex-1"><span className="sr-only">Tutor ou e-mail</span><input className="w-full" type="search" value={busca} maxLength={120} onChange={(e) => mudar(() => setBusca(e.target.value))} placeholder="Buscar por nome ou e-mail" /></label>
          <label><span className="sr-only">Ciclo</span><select value={ciclo} onChange={(e) => mudar(() => setCiclo(e.target.value))}><option value="">Mensal e anual</option><option value="mensal">Mensal</option><option value="anual">Anual</option></select></label>
          <label><span className="sr-only">Loja</span><select value={provedor} onChange={(e) => mudar(() => setProvedor(e.target.value))}><option value="">Todas as lojas</option>{Object.entries(LOJAS).map(([v, rotulo]) => <option key={v} value={v}>{rotulo}</option>)}</select></label>
        </form>

        {erro ? <Erro tentar={() => setRepetir((n) => n + 1)}>Não foi possível consultar as assinaturas. {erro}</Erro> : null}
        {!dados ? (erro ? null : <p role="status" className="admin-vazio">Consultando assinaturas…</p>) : !dados.itens.length ? (
          <p className="admin-vazio"><b>{filtrado ? "Nenhuma assinatura com estes filtros" : "Ninguém assinou ainda"}</b>{filtrado ? "Mude a situação ou limpe a busca." : "A primeira assinatura aparece aqui assim que a loja confirmar a compra."}</p>
        ) : (
          <div className={carregando ? "admin-carregando" : undefined} aria-busy={carregando}>
            <div className="admin-tabela">
              <table>
                <thead><tr><th scope="col">Tutor</th><th scope="col">Situação</th><th scope="col">Plano</th><th scope="col">Período</th><th scope="col" className="num">Valor</th><th scope="col"><span className="sr-only">Detalhes</span></th></tr></thead>
                <tbody>
                  {dados.itens.map((a) => (
                    <Fragment key={a.id}>
                      <tr>
                        <td><p className="font-semibold">{a.nome || "Tutor sem nome"}{a.sandbox ? <span className="admin-etiqueta">Compra de teste</span> : null}</p><p className="text-xs text-cinza">{a.email}</p></td>
                        <td><Situacao status={a.status} /></td>
                        <td>Premium {a.ciclo}<p className="text-xs text-cinza">{LOJAS[a.provedor] ?? a.provedor}</p></td>
                        <td className="whitespace-nowrap"><span className="text-cinza">{FIM[a.status] ?? "Até"}</span> {data(a.periodo_fim)}</td>
                        <td className={`num ${a.valor_centavos ? "font-semibold" : "text-cinza"}`}>{preco(a)}</td>
                        <td className="num"><button type="button" className="font-semibold text-azul-escuro underline-offset-4 hover:underline" aria-expanded={aberto === a.id} aria-label={`Detalhes da assinatura de ${a.nome || a.email}`} onClick={() => setAberto(aberto === a.id ? null : a.id)}>{aberto === a.id ? "Fechar" : "Detalhes"}</button></td>
                      </tr>
                      {aberto === a.id ? (
                        <tr>
                          <td colSpan={6} className="bg-suave">
                            <dl className="grid gap-x-8 gap-y-3 py-2 sm:grid-cols-2 xl:grid-cols-3">
                              {[
                                ["Período pago", `${data(a.periodo_inicio)} a ${data(a.periodo_fim)}`],
                                ["Último aviso da loja", SITUACOES[a.status_registrado]?.rotulo ?? a.status_registrado],
                                ["Forma de pagamento", PAGAMENTOS[a.forma_pagamento ?? ""] ?? "Não informada"],
                                ["Acesso no app", a.plano === "premium" ? "Premium" : "Grátis"],
                                ["Motivo do cancelamento", a.cancelamento_motivo ?? "Não informado"],
                              ].map(([rotulo, valor]) => <div key={rotulo}><dt className="text-xs text-cinza">{rotulo}</dt><dd className="font-semibold">{valor}</dd></div>)}
                            </dl>
                            <p className="pb-2 text-xs text-cinza">Quem cancela continua com o Premium até o fim do período pago. Cancelamentos e reembolsos são feitos na loja, não por aqui.</p>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <nav aria-label="Páginas de assinaturas" className="admin-paginas">
              <span>{numero(dados.total)} {dados.total === 1 ? "assinatura" : "assinaturas"}, página {pagina + 1} de {paginas}</span>
              <div>
                <button type="button" className="admin-botao" disabled={pagina === 0} onClick={() => irPara(pagina - 1)}>Anterior</button>
                <button type="button" className="admin-botao" disabled={pagina + 1 >= paginas} onClick={() => irPara(pagina + 1)}>Próxima</button>
              </div>
            </nav>
          </div>
        )}
        {dados?.compras_de_teste ? <p className="admin-nota">{numero(dados.compras_de_teste)} {dados.compras_de_teste === 1 ? "compra de teste da equipe aparece" : "compras de teste da equipe aparecem"} na lista, mas {dados.compras_de_teste === 1 ? "fica" : "ficam"} fora dos valores e das contagens.</p> : null}
      </section>
    </>
  );
}
