"use client";
// Produtos da loja: lista com busca e filtro, acerto rápido de estoque (a equipe
// toda) e o formulário de cadastro (dono e gerente).
import { useEffect, useState } from "react";
import { inteiro, reais } from "@/lib/lojista/formato";
import { acertarEstoque, CATEGORIAS_PRODUTO, listarProdutos, mensagemDoErro, VENDAS_PRODUTO, type Produto } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";
import { Aviso, Botao, Carregando, Cartao, Entrada, ErroDeCarga, Etiqueta, Selecao, Vazio } from "../ui";
import { FormProduto } from "./FormProduto";
import { ESTOQUE_MAX, estoqueBaixo } from "./regras";

type Filtro = "todos" | "ativos" | "baixo" | "desligados";
const FILTROS: Record<Filtro, { nome: string; serve: (p: Produto) => boolean }> = {
  todos: { nome: "Todos", serve: () => true },
  ativos: { nome: "Ativos", serve: p => p.active },
  baixo: { nome: "Estoque baixo", serve: estoqueBaixo },
  desligados: { nome: "Desligados", serve: p => !p.active },
};
type Carga = { tipo: "carregando" } | { tipo: "erro"; mensagem: string } | { tipo: "pronto"; itens: Produto[] };
/** Busca sem diferença de maiúscula nem de acento. */
const semAcento = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

export function Produtos({ lojaId, gestao }: { lojaId: string; gestao: boolean }) {
  const [carga, setCarga] = useState<Carga>({ tipo: "carregando" });
  const [tentativa, setTentativa] = useState(0);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  /** Formulário aberto: `produto` nulo é um produto novo. */
  const [janela, setJanela] = useState<{ produto: Produto | null } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    async function carregar() {
      try {
        const itens = await listarProdutos(supabaseLojista(), lojaId);
        if (vivo) setCarga({ tipo: "pronto", itens });
      } catch (e) {
        if (vivo) setCarga({ tipo: "erro", mensagem: mensagemDoErro(e, "Não foi possível carregar os produtos. Confira a conexão e tente de novo.") });
      }
    }
    void carregar();
    return () => { vivo = false; };
  }, [lojaId, tentativa]);

  if (carga.tipo === "carregando") return <Carregando texto="Carregando os produtos…" />;
  if (carga.tipo === "erro") return <ErroDeCarga mensagem={carga.mensagem} aoTentar={() => { setCarga({ tipo: "carregando" }); setTentativa(n => n + 1); }} />;

  const itens = carga.itens;
  const termo = semAcento(busca);
  const visiveis = itens.filter(p => FILTROS[filtro].serve(p) && (!termo || semAcento(p.name).includes(termo)));
  function estoqueMudou(id: string, estoque: number) {
    setCarga(c => c.tipo === "pronto" ? { tipo: "pronto", itens: c.itens.map(p => p.id === id ? { ...p, stock: estoque } : p) } : c);
  }
  function salvou(novo: boolean) {
    setJanela(null); setAviso(novo ? "Produto cadastrado." : "Produto atualizado.");
    setTentativa(n => n + 1);
  }
  const novoProduto = gestao ? <Botao onClick={() => { setAviso(null); setJanela({ produto: null }); }}>Novo produto</Botao> : null;

  return <>
    {aviso ? <div className="mb-4"><Aviso tipo="ok">{aviso}</Aviso></div> : null}
    {!itens.length ? <Vazio titulo="Nenhum produto cadastrado"
      texto={gestao ? "Cadastre o primeiro produto para montar a vitrine da loja no app." : "Quando o responsável ou o gerente cadastrar produtos, eles aparecem aqui para você acertar o estoque."}>{novoProduto}</Vazio>
      : <Cartao>
        <div className="mb-2 flex flex-wrap items-end gap-3">
          <label className="flex min-w-0 flex-1 basis-56 flex-col gap-1.5 text-sm font-semibold">Buscar pelo nome
            <Entrada type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Ex.: ração" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Mostrar
            <Selecao value={filtro} onChange={e => setFiltro(e.target.value as Filtro)}>
              {(Object.keys(FILTROS) as Filtro[]).map(k => <option key={k} value={k}>{FILTROS[k].nome} ({itens.filter(FILTROS[k].serve).length})</option>)}
            </Selecao>
          </label>
          {novoProduto}
        </div>
        {!gestao ? <p className="text-xs text-cinza">Você pode acertar o estoque. Preço e cadastro ficam com o responsável ou o gerente.</p> : null}
        {visiveis.length ? <ul className="divide-y divide-borda">
          {visiveis.map(p => <li key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
            <div className="min-w-0 flex-1 basis-64">
              <p className="break-words font-bold">{p.name}</p>
              <p className="mt-0.5 text-sm text-cinza">{CATEGORIAS_PRODUTO[p.categoria]} · {VENDAS_PRODUTO[p.venda]}</p>
              {estoqueBaixo(p) || !p.active || p.bloqueado_admin ? <p className="mt-2 flex flex-wrap items-center gap-2">
                {estoqueBaixo(p) ? <Etiqueta tipo="alerta">Estoque baixo</Etiqueta> : null}
                {!p.active ? <Etiqueta tipo="neutro">Desligado</Etiqueta> : null}
                {p.bloqueado_admin ? <><Etiqueta tipo="erro">Bloqueado pela moderação</Etiqueta><span className="text-xs text-cinza">Não aparece para os tutores.</span></> : null}
              </p> : null}
            </div>
            <p className="w-28 text-sm font-bold">{reais(p.price_cents)}</p>
            <EstoqueRapido produto={p} aoMudar={estoque => estoqueMudou(p.id, estoque)} />
            {gestao ? <Botao variante="claro" pequeno onClick={() => { setAviso(null); setJanela({ produto: p }); }}>Editar</Botao> : null}
          </li>)}
        </ul> : <p className="py-8 text-sm text-cinza">Nenhum produto com essa busca e esse filtro.</p>}
      </Cartao>}
    {janela ? <FormProduto lojaId={lojaId} produto={janela.produto} aoFechar={() => setJanela(null)} aoSalvar={() => salvou(!janela.produto)} /> : null}
  </>;
}

/** Contagem do dia: muda só o estoque. Se o servidor recusar, o número volta ao que estava. */
function EstoqueRapido({ produto, aoMudar }: { produto: Produto; aoMudar: (estoque: number) => void }) {
  const [base, setBase] = useState(produto.stock);
  const [texto, setTexto] = useState(String(produto.stock));
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  // O estoque mudou por fora (lista recarregada depois de editar o produto): o campo acompanha.
  if (base !== produto.stock) { setBase(produto.stock); setTexto(String(produto.stock)); }
  const mudou = texto.trim() !== String(produto.stock);

  async function salvar() {
    if (ocupado || !mudou) return;
    const novo = inteiro(texto, 0, ESTOQUE_MAX);
    if (novo === null) { setErro("Use um número inteiro, de 0 a 1.000.000."); return; }
    setOcupado(true); setErro(null);
    try { await acertarEstoque(supabaseLojista(), produto.id, novo); setSalvo(true); aoMudar(novo); }
    catch (e) { setTexto(String(produto.stock)); setErro(mensagemDoErro(e)); }
    finally { setOcupado(false); }
  }
  return <form className="flex w-44 flex-col gap-1" onSubmit={e => { e.preventDefault(); void salvar(); }}>
    <div className="flex items-center gap-2">
      <label className="flex items-center gap-2 text-xs font-semibold text-cinza">Estoque
        <Entrada inputMode="numeric" value={texto} disabled={ocupado} aria-label={`Estoque de ${produto.name}`} className="w-20 py-2 text-center"
          onChange={e => { setTexto(e.target.value); setErro(null); setSalvo(false); }} />
      </label>
      {mudou || ocupado ? <Botao type="submit" pequeno variante="destaque" disabled={ocupado}>{ocupado ? "Salvando…" : "Salvar"}</Botao> : null}
    </div>
    {erro ? <span role="alert" className="text-xs font-medium text-perigo">{erro}</span> : salvo && !mudou ? <span role="status" className="text-xs text-cinza">Estoque salvo.</span> : null}
  </form>;
}
