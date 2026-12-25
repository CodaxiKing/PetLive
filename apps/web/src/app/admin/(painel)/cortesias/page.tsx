"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Cabecalho, numero, useAdmin } from "@/components/admin/Painel";
import { Erro, Esqueleto, Segmentos, Situacao } from "@/components/admin/Pecas";
import { rpcAdmin } from "@/lib/admin/supabase";

type Cortesia = {
  id: string; tutor_id: string; nome: string | null; email: string | null; tipo: string; motivo: string;
  inicio: string; fim: string; encerrada_em: string | null; situacao: "ativa" | "terminou"; encerrada_antes: boolean; por: string | null; assinou: boolean;
};
type Resposta = {
  total: number; pagina: number; por_pagina: number; sem_prazo: number;
  resumo: { ativas: number; terminaram: number; acabam_7d: number; assinaram: number; pessoas: number };
  itens: Cortesia[];
};
type Conta = { id: string; nome: string; email: string; plano: string; pagando: boolean; cortesia_ate: string | null };

const TIPOS: Record<string, string> = { teste: "Testador", parceiro: "Parceiro ou influenciador", compensacao: "Compensação por problema", outro: "Outro" };
const PRAZOS = [7, 30, 90, 180, 365];
const data = (v: string) => new Date(v).toLocaleDateString("pt-BR");
const faltam = (fim: string) => {
  const dias = Math.ceil((new Date(fim).getTime() - Date.now()) / 86_400_000);
  return dias <= 1 ? "acaba em menos de 1 dia" : `faltam ${dias} dias`;
};
const nomeDe = (c: { nome: string | null; email: string | null }) => c.nome || c.email || "Tutor sem nome";

/** Premium cortesia: dar o Premium por um prazo, prorrogar e encerrar antes. */
export default function Cortesias() {
  const admin = useAdmin();
  return ["super", "financeiro", "suporte", "leitura"].includes(admin.papel)
    ? <Lista podeEditar={["super", "financeiro"].includes(admin.papel)} />
    : <Erro>Sua função não permite consultar cortesias.</Erro>;
}

function Lista({ podeEditar }: { podeEditar: boolean }) {
  const [situacao, setSituacao] = useState("");
  const [pagina, setPagina] = useState(0);
  const [repetir, setRepetir] = useState(0);
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  // Quem veio da ficha do tutor já chega com a pessoa na busca.
  const [para, setPara] = useState(() => (podeEditar && typeof window !== "undefined" ? sessionStorage.getItem("petlive-cortesia-para") ?? "" : ""));
  const [nova, setNova] = useState(Boolean(para));
  useEffect(() => sessionStorage.removeItem("petlive-cortesia-para"), []);
  const [acao, setAcao] = useState<{ id: string; tipo: "prorrogar" | "encerrar" } | null>(null);

  useEffect(() => {
    let ativo = true;
    rpcAdmin<Resposta>("admin_cortesias", { p_situacao: situacao || null, p_pagina: pagina }).then(
      (d) => { if (ativo) { setDados(d); setErro(null); } },
      (e: Error) => { if (ativo) setErro(e.message); },
    );
    return () => { ativo = false; };
  }, [situacao, pagina, repetir]);

  function pronto(mensagem: string) {
    setAviso(mensagem);
    setNova(false);
    setAcao(null);
    setRepetir((n) => n + 1);
  }
  const r = dados?.resumo;
  const paginas = Math.max(1, Math.ceil((dados?.total ?? 0) / (dados?.por_pagina ?? 25)));

  return (
    <>
      <Cabecalho titulo="Premium cortesia" subtitulo="Premium de graça por um prazo, para testadores, parceiros e compensações">
        <button type="button" className="admin-botao" onClick={() => setRepetir((n) => n + 1)}>Atualizar</button>
        {podeEditar && !nova ? <button type="button" className="admin-botao admin-botao-forte" onClick={() => { setPara(""); setNova(true); setAviso(""); }}>Dar cortesia</button> : null}
      </Cabecalho>
      {aviso ? <p role="status" className="admin-aviso admin-aviso-bom">{aviso}</p> : null}
      {nova ? <Nova para={para} pronto={pronto} cancelar={() => setNova(false)} /> : null}

      {r ? (
        <section className="admin-bloco" aria-label="Resumo das cortesias">
          <div className="admin-destaque" style={{ marginBottom: 0 }}>
            <div><h2>Ativas agora</h2><strong>{numero(r.ativas)}</strong><p>Não contam como receita nem como assinantes.</p></div>
            <dl>
              <div><dt>Acabam em 7 dias</dt><dd>{numero(r.acabam_7d)}</dd></div>
              <div><dt>Pessoas que já ganharam</dt><dd>{numero(r.pessoas)}</dd></div>
              <div><dt>Assinaram depois</dt><dd>{numero(r.assinaram)}</dd></div>
            </dl>
          </div>
          {dados?.sem_prazo ? <p className="admin-nota">{numero(dados.sem_prazo)} {dados.sem_prazo === 1 ? "conta tem" : "contas têm"} o Premium ligado direto no banco, sem assinatura nem cortesia. Para dar um prazo, crie uma cortesia para ela.</p> : null}
        </section>
      ) : erro ? null : <Esqueleto linhas={3} />}

      <section className="admin-bloco" aria-label="Lista de cortesias">
        <div className="mb-4">
          <Segmentos rotulo="Situação" valor={situacao} aoMudar={(v) => { setSituacao(v); setPagina(0); setAcao(null); }}
            opcoes={[{ valor: "", rotulo: "Todas" }, { valor: "ativa", rotulo: "Ativas", n: r?.ativas }, { valor: "terminou", rotulo: "Terminaram", n: r?.terminaram }]} />
        </div>
        {erro ? <Erro tentar={() => setRepetir((n) => n + 1)}>Não foi possível consultar as cortesias. {erro}</Erro> : null}
        {!dados ? null : !dados.itens.length ? (
          <p className="admin-vazio"><b>{situacao ? "Nenhuma cortesia nesta situação" : "Nenhuma cortesia ainda"}</b>{situacao ? "Escolha outra situação." : "Use Dar cortesia para liberar o Premium a alguém por um prazo."}</p>
        ) : (
          <>
            <div className="admin-tabela">
              <table>
                <thead><tr><th scope="col">Tutor</th><th scope="col">Situação</th><th scope="col">Prazo</th><th scope="col">Motivo</th><th scope="col">Quem deu</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
                <tbody>
                  {dados.itens.map((c) => (
                    <tr key={c.id}>
                      <td><p className="font-semibold">{nomeDe(c)}{c.assinou ? <span className="admin-etiqueta">Assinou depois</span> : null}</p><p className="text-xs text-cinza">{c.email}</p></td>
                      <td><Situacao status={c.situacao === "ativa" ? "ativa" : c.encerrada_antes ? "cortesia_encerrada" : "cortesia_terminou"} /></td>
                      <td className="whitespace-nowrap">{data(c.inicio)} a {data(c.encerrada_antes && c.encerrada_em ? c.encerrada_em : c.fim)}{c.situacao === "ativa" ? <p className="text-xs text-cinza">{faltam(c.fim)}</p> : null}</td>
                      <td className="max-w-72"><p>{c.motivo}</p><p className="text-xs text-cinza">{TIPOS[c.tipo] ?? c.tipo}</p></td>
                      <td>{c.por ?? "Fora da equipe"}</td>
                      <td className="num">
                        {!podeEditar || c.situacao !== "ativa" ? null : acao?.id === c.id
                          ? <Acao key={acao.tipo} cortesia={c} tipo={acao.tipo} pronto={pronto} cancelar={() => setAcao(null)} />
                          : <span className="inline-flex gap-4">
                              <button type="button" className="admin-elo" aria-label={`Prorrogar a cortesia de ${nomeDe(c)}`} onClick={() => setAcao({ id: c.id, tipo: "prorrogar" })}>Prorrogar</button>
                              <button type="button" className="admin-elo text-perigo" aria-label={`Encerrar a cortesia de ${nomeDe(c)}`} onClick={() => setAcao({ id: c.id, tipo: "encerrar" })}>Encerrar</button>
                            </span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav aria-label="Páginas de cortesias" className="admin-paginas">
              <span>{numero(dados.total)} {dados.total === 1 ? "cortesia" : "cortesias"}, página {pagina + 1} de {paginas}</span>
              <div>
                <button type="button" className="admin-botao" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>Anterior</button>
                <button type="button" className="admin-botao" disabled={pagina + 1 >= paginas} onClick={() => setPagina(pagina + 1)}>Próxima</button>
              </div>
            </nav>
          </>
        )}
      </section>
    </>
  );
}

/** Prorrogar ou encerrar, confirmado na própria linha. */
function Acao({ cortesia, tipo, pronto, cancelar }: { cortesia: Cortesia; tipo: "prorrogar" | "encerrar"; pronto: (m: string) => void; cancelar: () => void }) {
  const [dias, setDias] = useState(30);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  async function confirmar() {
    setOcupado(true);
    setErro("");
    try {
      if (tipo === "encerrar") {
        await rpcAdmin("admin_cortesia_encerrar", { p_id: cortesia.id });
        pronto(`Cortesia de ${nomeDe(cortesia)} encerrada.`);
      } else {
        const r = await rpcAdmin<{ fim: string }>("admin_cortesia_prorrogar", { p_id: cortesia.id, p_dias: dias });
        pronto(`Cortesia de ${nomeDe(cortesia)} vai até ${data(r.fim)}.`);
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível concluir.");
      setOcupado(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 whitespace-normal">
      {tipo === "prorrogar"
        ? <label><span className="sr-only">Dias a mais</span><select value={dias} disabled={ocupado} onChange={(e) => setDias(Number(e.target.value))}>{PRAZOS.slice(0, 4).map((d) => <option key={d} value={d}>Mais {d} dias</option>)}</select></label>
        : <span className="w-full text-xs">Perde o Premium agora e recebe um aviso.</span>}
      <button type="button" className="admin-botao admin-botao-forte" disabled={ocupado} onClick={confirmar}>{tipo === "prorrogar" ? "Prorrogar" : "Encerrar agora"}</button>
      <button type="button" className="admin-botao" disabled={ocupado} onClick={cancelar}>Voltar</button>
      {erro ? <p role="alert" className="w-full text-xs text-perigo">{erro}</p> : null}
    </div>
  );
}

function Nova({ para, pronto, cancelar }: { para: string; pronto: (m: string) => void; cancelar: () => void }) {
  const [busca, setBusca] = useState(para);
  const [achados, setAchados] = useState<{ termo: string; contas: Conta[]; erro?: string } | null>(null);
  const [conta, setConta] = useState<Conta | null>(null);
  const [dias, setDias] = useState(30);
  const [tipo, setTipo] = useState("teste");
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const termo = busca.trim();

  useEffect(() => {
    if (termo.length < 3) return;
    let ativo = true;
    const timer = setTimeout(() => {
      rpcAdmin<{ contas: Conta[] }>("admin_contas", { p_busca: termo, p_filtro: "todas", p_limite: 6 }).then(
        (r) => { if (ativo) setAchados({ termo, contas: r.contas }); },
        (e: Error) => { if (ativo) setAchados({ termo, contas: [], erro: e.message }); },
      );
    }, 300);
    return () => { ativo = false; clearTimeout(timer); };
  }, [termo]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!conta || ocupado) return;
    setOcupado(true);
    setErro("");
    try {
      const r = await rpcAdmin<{ fim: string }>("admin_cortesia_conceder", { p_tutor: conta.id, p_dias: dias, p_tipo: tipo, p_motivo: motivo });
      pronto(`${conta.nome} tem o Premium até ${data(r.fim)}.`);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível dar a cortesia.");
      setOcupado(false);
    }
  }
  const impedida = (c: Conta) => (c.pagando ? "Já assina" : c.cortesia_ate ? `Cortesia até ${data(c.cortesia_ate)}` : null);
  const lista = termo.length >= 3 && achados?.termo === termo ? achados : null;

  return (
    <section className="admin-bloco mb-4" aria-label="Dar cortesia">
      <h2>Dar cortesia</h2>
      <form className="admin-formulario" onSubmit={salvar}>
        {conta ? (
          <div className="admin-escolhida"><div><b>{conta.nome}</b><small>{conta.email}</small></div><button type="button" className="admin-elo" disabled={ocupado} onClick={() => { setConta(null); setErro(""); }}>Trocar</button></div>
        ) : (
          <div>
            <label>Quem vai ganhar<input type="search" autoFocus value={busca} maxLength={120} placeholder="Nome, e-mail ou nome do pet" onChange={(e) => setBusca(e.target.value)} /></label>
            {termo.length < 3 ? <small>Digite pelo menos 3 letras. A pessoa precisa ter conta no app.</small>
              : !lista ? <small role="status">Buscando…</small>
              : lista.erro ? <small role="alert" className="text-perigo">{lista.erro}</small>
              : !lista.contas.length ? <small role="status">Nenhuma conta encontrada.</small>
              : <ul className="admin-achados">{lista.contas.map((c) => {
                  const motivoImpedida = impedida(c);
                  return <li key={c.id}><button type="button" disabled={Boolean(motivoImpedida)} onClick={() => setConta(c)}><span><b>{c.nome}</b><small>{c.email}</small></span><small>{motivoImpedida ?? (c.plano === "premium" ? "Premium sem prazo" : "Grátis")}</small></button></li>;
                })}</ul>}
          </div>
        )}
        <div className="admin-campos">
          <label>Prazo<select value={dias} disabled={ocupado} onChange={(e) => setDias(Number(e.target.value))}>{PRAZOS.map((d) => <option key={d} value={d}>{d === 365 ? "1 ano" : `${d} dias`}</option>)}</select></label>
          <label>Tipo<select value={tipo} disabled={ocupado} onChange={(e) => setTipo(e.target.value)}>{Object.entries(TIPOS).map(([v, rotulo]) => <option key={v} value={v}>{rotulo}</option>)}</select></label>
        </div>
        <label>Motivo<input required minLength={3} maxLength={300} value={motivo} disabled={ocupado} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: participa do teste interno" /><small>Só a equipe vê. A pessoa recebe um aviso com o prazo, sem o motivo.</small></label>
        {erro ? <Erro>{erro}</Erro> : null}
        <div className="flex flex-wrap gap-2">
          <button className="admin-botao admin-botao-forte" disabled={!conta || motivo.trim().length < 3 || ocupado}>{ocupado ? "Liberando…" : "Liberar Premium"}</button>
          <button type="button" className="admin-botao" disabled={ocupado} onClick={cancelar}>Cancelar</button>
        </div>
      </form>
    </section>
  );
}
