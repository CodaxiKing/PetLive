"use client";

import { useEffect, useState } from "react";
import { Cabecalho, haQuanto, numero } from "@/components/admin/Painel";
import { Erro, Esqueleto, Segmentos, Situacao } from "@/components/admin/Pecas";
import { rpcAdmin } from "@/lib/admin/supabase";
import { Ficha } from "./Ficha";
import { PilhaPets, type PetResumo } from "./FotoPet";

type Filtro = "todos" | "ativos" | "inativos" | "premium" | "gratis" | "sem_pet" | "pendencia" | "suspensos";
type Tutor = {
  id: string; nome: string; email: string | null; cidade: string | null; plano: string; criado_em: string; ultimo_uso: string | null;
  situacao: "ativa" | "inativa" | "suspensa"; equipe: boolean; lojista: boolean; pendencias: string[]; n_pets: number; pets: PetResumo[];
};
type Resposta = { total: number; pagina: number; por_pagina: number; resumo: Record<Filtro | "novos_30d" | "pets", number>; itens: Tutor[] };

const POR_PAGINA = 24;
const FILTROS: [Filtro, string][] = [
  ["todos", "Todos"], ["ativos", "Ativos"], ["inativos", "Inativos"], ["premium", "Premium"], ["gratis", "Grátis"],
  ["sem_pet", "Sem pet"], ["pendencia", "Com pendência"], ["suspensos", "Suspensos"],
];
const PENDENCIAS: Record<string, string> = { pet_perdido: "Pet perdido agora", lgpd: "Pedido de privacidade", pagamento: "Pagamento falhou" };
const data = (v: string) => new Date(v).toLocaleDateString("pt-BR");

function csv(linhas: Tutor[]): string {
  // Aspas dobradas e um apóstrofo no começo de fórmulas, para a planilha não executar nada.
  const campo = (v: string) => `"${v.replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const situacao = { ativa: "Ativa", inativa: "Inativa", suspensa: "Suspensa" };
  return "\uFEFF" + [
    ["Nome", "E-mail", "Cidade", "Plano", "Situação", "Pets", "Desde", "Último uso", "Pendências"],
    ...linhas.map((l) => [l.nome, l.email ?? "", l.cidade ?? "", l.plano === "premium" ? "Premium" : "Grátis", situacao[l.situacao], String(l.n_pets), data(l.criado_em),
      l.ultimo_uso ? data(l.ultimo_uso) : "", l.pendencias.map((p) => PENDENCIAS[p] ?? p).join(", ")]),
  ].map((l) => l.map(campo).join(";")).join("\n");
}

/**
 * Usuários e pets: um card por tutor, com as fotos dos pets, filtros e
 * pendências. O card abre a ficha (sem dados de saúde, BUSINESS.md 17.3).
 */
export default function Usuarios() {
  const [texto, setTexto] = useState("");
  // Mudar a busca, o filtro ou a ordem sempre volta para a primeira página.
  const [consulta, setConsulta] = useState<{ busca: string; filtro: Filtro; ordem: string; pagina: number }>({ busca: "", filtro: "todos", ordem: "recentes", pagina: 0 });
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [repetir, setRepetir] = useState(0);
  const [aberto, setAberto] = useState<string | null>(null);
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    const busca = texto.trim();
    const t = setTimeout(() => setConsulta((c) => (c.busca === busca ? c : { ...c, busca, pagina: 0 })), 300);
    return () => clearTimeout(t);
  }, [texto]);

  useEffect(() => {
    let ativo = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a lista anterior fica na tela, esmaecida
    setCarregando(true);
    rpcAdmin<Resposta>("admin_tutores", { p_busca: consulta.busca || null, p_filtro: consulta.filtro, p_ordem: consulta.ordem, p_pagina: consulta.pagina, p_por_pagina: POR_PAGINA }).then(
      (d) => { if (ativo) { setDados(d); setErro(""); setCarregando(false); } },
      (e: Error) => { if (ativo) { setErro(e.message); setCarregando(false); } },
    );
    return () => { ativo = false; };
  }, [consulta, repetir]);

  const mudar = (parte: Partial<typeof consulta>) => setConsulta((c) => ({ ...c, pagina: 0, ...parte }));

  async function exportar() {
    setExportando(true);
    try {
      const tudo = await rpcAdmin<Resposta>("admin_tutores", { p_busca: consulta.busca || null, p_filtro: consulta.filtro, p_ordem: consulta.ordem, p_pagina: 0, p_por_pagina: 2000 });
      const url = URL.createObjectURL(new Blob([csv(tudo.itens)], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `petlive-tutores-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErro((e as Error).message);
    }
    setExportando(false);
  }

  const r = dados?.resumo;
  const paginas = Math.max(1, Math.ceil((dados?.total ?? 0) / POR_PAGINA));

  return (
    <>
      <Cabecalho titulo="Usuários e pets" subtitulo="Quem usa o PetLive, seus pets e o que precisa de atenção">
        <button type="button" className="admin-botao" onClick={() => setRepetir((n) => n + 1)}>Atualizar</button>
        <button type="button" className="admin-botao" disabled={exportando || !dados?.total} onClick={exportar}>{exportando ? "Exportando…" : "Exportar CSV"}</button>
      </Cabecalho>

      {r ? (
        <section className="admin-bloco" aria-label="Resumo dos tutores">
          <div className="admin-destaque" style={{ marginBottom: 0 }}>
            <div><h2>{consulta.busca ? "Tutores na busca" : "Tutores"}</h2><strong>{numero(r.todos)}</strong><p>{numero(r.ativos)} {r.ativos === 1 ? "usou" : "usaram"} o app nos últimos 30 dias.</p></div>
            <dl>
              <div><dt>Pets</dt><dd>{numero(r.pets)}</dd></div>
              <div><dt>Novos em 30 dias</dt><dd>{numero(r.novos_30d)}</dd></div>
              <div><dt>Premium</dt><dd>{numero(r.premium)}</dd></div>
              <div><dt>Com pendência</dt><dd>{numero(r.pendencia)}</dd></div>
            </dl>
          </div>
        </section>
      ) : null}

      <div className="admin-barra">
        <label className="admin-barra-busca"><span className="sr-only">Buscar tutor</span><input type="search" value={texto} maxLength={120} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar por nome, e-mail, cidade ou pet" /></label>
        <label><span className="sr-only">Ordem</span><select value={consulta.ordem} onChange={(e) => mudar({ ordem: e.target.value })}><option value="recentes">Mais novos</option><option value="uso">Uso mais recente</option><option value="pets">Mais pets</option><option value="nome">Nome, de A a Z</option></select></label>
        <Segmentos rotulo="Filtrar tutores" valor={consulta.filtro} aoMudar={(filtro) => mudar({ filtro })} opcoes={FILTROS.map(([valor, rotulo]) => ({ valor, rotulo, n: r?.[valor] }))} />
      </div>

      {erro ? <div className="mb-4"><Erro tentar={() => setRepetir((n) => n + 1)}>Não foi possível consultar os tutores. {erro}</Erro></div> : null}
      {!dados ? (erro ? null : <Esqueleto linhas={5} />) : !dados.itens.length ? (
        <section className="admin-bloco"><p className="admin-vazio"><b>Ninguém encontrado</b>{consulta.busca ? "Confira a busca ou escolha outro filtro." : "Nenhum tutor neste filtro."}</p></section>
      ) : (
        <>
          <ul className={`admin-tutores ${carregando ? "admin-carregando" : ""}`} aria-busy={carregando}>
            {dados.itens.map((t) => <li key={t.id}><Cartao t={t} abrir={() => setAberto(t.id)} /></li>)}
          </ul>
          <nav aria-label="Páginas de tutores" className="admin-paginas">
            <span>{numero(dados.total)} {dados.total === 1 ? "tutor" : "tutores"}, página {consulta.pagina + 1} de {paginas}</span>
            <div>
              <button type="button" className="admin-botao" disabled={consulta.pagina === 0 || carregando} onClick={() => mudar({ pagina: consulta.pagina - 1 })}>Anterior</button>
              <button type="button" className="admin-botao" disabled={consulta.pagina + 1 >= paginas || carregando} onClick={() => mudar({ pagina: consulta.pagina + 1 })}>Próxima</button>
            </div>
          </nav>
        </>
      )}
      {aberto ? <Ficha key={aberto} id={aberto} fechar={() => setAberto(null)} mudou={() => setRepetir((n) => n + 1)} /> : null}
    </>
  );
}

function Cartao({ t, abrir }: { t: Tutor; abrir: () => void }) {
  const nomes = t.pets.map((p) => p.nome).join(", ");
  return (
    <button type="button" className="admin-tutor" onClick={abrir}>
      <span className="admin-tutor-topo">
        <span className="admin-avatar" aria-hidden="true">{t.nome.charAt(0).toUpperCase()}</span>
        <span className="admin-tutor-nome"><b>{t.nome}</b><small>{t.email ?? "Sem e-mail"}</small></span>
        <span className="admin-plano" data-premium={t.plano === "premium" || undefined}>{t.plano === "premium" ? "Premium" : "Grátis"}</span>
      </span>
      <span className="admin-tutor-dados">
        <span><small>Situação</small><Situacao status={`conta_${t.situacao}`} /></span>
        <span><small>Último uso</small>{haQuanto(t.ultimo_uso)}</span>
        <span><small>Desde</small>{data(t.criado_em)}</span>
      </span>
      {t.pendencias.length || t.equipe || t.lojista ? (
        <span className="admin-tutor-marcas">
          {t.pendencias.map((p) => <span key={p} data-alerta>{PENDENCIAS[p] ?? p}</span>)}
          {t.equipe ? <span>Equipe</span> : null}
          {t.lojista ? <span>Lojista</span> : null}
        </span>
      ) : null}
      <span className="admin-tutor-pets">
        {t.n_pets ? <><PilhaPets pets={t.pets} total={t.n_pets} /><small>{nomes}</small></> : <small>Nenhum pet cadastrado</small>}
      </span>
    </button>
  );
}
