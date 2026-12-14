"use client";
// Cadastro e edição de produto (dono e gerente). Na edição vai só o que mudou.
import { useState } from "react";
import { CATEGORIAS_PRODUTO, mensagemDoErro, salvarProduto, VENDAS_PRODUTO, type CategoriaProduto, type Produto } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";
import { AreaTexto, Aviso, Botao, Campo, Chave, Entrada, Janela, Selecao } from "../ui";
import { formDoProduto, lerProduto, soMudancas, type Erros, type FormProduto as Form } from "./regras";

const AJUDA_VENDA: Record<Produto["venda"], string> = {
  app: "O tutor pede pelo app, enquanto houver estoque.",
  local_com_receita: "Aparece na vitrine, mas o tutor só compra na loja, levando a receita.",
  oculto: "Fica guardado no seu catálogo e não aparece para os tutores.",
};

export function FormProduto({ lojaId, produto, aoFechar, aoSalvar }: { lojaId: string; produto: Produto | null; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState<Form>(() => formDoProduto(produto));
  const [erros, setErros] = useState<Erros>({});
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  function por<K extends keyof Form>(campo: K, valor: Form[K]) { setF(a => ({ ...a, [campo]: valor })); }

  async function salvar() {
    if (ocupado) return;
    const lido = lerProduto(f);
    if (lido.erros) { setErros(lido.erros); setErro("Confira os campos marcados em vermelho."); return; }
    setErros({}); setErro(null);
    const campos = produto ? soMudancas(lerProduto(formDoProduto(produto)).campos, lido.campos) : lido.campos;
    if (!Object.keys(campos).length) { aoFechar(); return; }
    setOcupado(true);
    try { await salvarProduto(supabaseLojista(), lojaId, produto?.id ?? null, campos); aoSalvar(); }
    catch (e) { setErro(mensagemDoErro(e)); setOcupado(false); }
  }

  return <Janela titulo={produto ? "Editar produto" : "Novo produto"} aoFechar={() => { if (!ocupado) aoFechar(); }}>
    <form className="flex flex-col gap-5" noValidate onSubmit={e => { e.preventDefault(); void salvar(); }}>
      {produto?.bloqueado_admin ? <Aviso tipo="alerta">Este produto foi bloqueado pela moderação e não aparece para os tutores, mesmo ativo.</Aviso> : null}
      <fieldset disabled={ocupado} className="flex flex-col gap-5">
        <Campo rotulo="Nome" erro={erros.name}><Entrada autoFocus value={f.name} maxLength={120} onChange={e => por("name", e.target.value)} /></Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Categoria">
            <Selecao value={f.categoria} onChange={e => por("categoria", e.target.value as CategoriaProduto)}>
              {(Object.keys(CATEGORIAS_PRODUTO) as CategoriaProduto[]).map(c => <option key={c} value={c}>{CATEGORIAS_PRODUTO[c]}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Preço (R$)" erro={erros.preco}><Entrada inputMode="decimal" placeholder="0,00" value={f.preco} onChange={e => por("preco", e.target.value)} /></Campo>
        </div>
        <Campo rotulo="Descrição (opcional)" erro={erros.description}><AreaTexto value={f.description} maxLength={1000} onChange={e => por("description", e.target.value)} /></Campo>
        <Campo rotulo="Código de barras (opcional)" erro={erros.barcode}><Entrada value={f.barcode} maxLength={40} onChange={e => por("barcode", e.target.value)} /></Campo>

        <Campo rotulo="Como vende" ajuda={AJUDA_VENDA[f.venda]}>
          <Selecao value={f.venda} onChange={e => por("venda", e.target.value as Produto["venda"])}>
            {(Object.keys(VENDAS_PRODUTO) as Produto["venda"][]).map(v => <option key={v} value={v}>{VENDAS_PRODUTO[v]}</option>)}
          </Selecao>
        </Campo>
        {f.venda === "local_com_receita" ? <Campo rotulo="Aviso sobre a receita (opcional)" ajuda="Aparece para o tutor no produto. Ex.: traga a receita original do veterinário." erro={erros.receita_msg}>
          <AreaTexto rows={2} value={f.receita_msg} maxLength={300} onChange={e => por("receita_msg", e.target.value)} />
        </Campo> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Chave rotulo="Mostrar o preço" ajuda="Desligado, o tutor vê o produto sem o valor." marcado={f.mostrar_preco} aoMudar={v => por("mostrar_preco", v)} />
          <Chave rotulo="Mostrar o estoque" ajuda="Ligado, o tutor vê quantas unidades restam." marcado={f.mostrar_estoque} aoMudar={v => por("mostrar_estoque", v)} />
        </div>
        <Campo rotulo="Recado para o tutor (opcional)" ajuda="Um aviso curto que aparece junto do produto." erro={erros.mensagem_tutor}>
          <AreaTexto rows={2} value={f.mensagem_tutor} maxLength={300} onChange={e => por("mensagem_tutor", e.target.value)} />
        </Campo>

        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Estoque" erro={erros.estoque}><Entrada inputMode="numeric" value={f.estoque} onChange={e => por("estoque", e.target.value)} /></Campo>
          <Campo rotulo="Estoque mínimo" ajuda="O aviso de estoque baixo aparece quando o estoque chega a este número ou menos." erro={erros.estoque_min}>
            <Entrada inputMode="numeric" value={f.estoque_min} onChange={e => por("estoque_min", e.target.value)} />
          </Campo>
        </div>
        <Chave rotulo="Esconder quando o estoque acabar" ajuda="Vale para o que é vendido pelo app: sem estoque, o produto sai da vitrine até você repor." marcado={f.hide_when_zero} aoMudar={v => por("hide_when_zero", v)} />
        <Chave rotulo="Produto ativo" ajuda="Desligado, sai da vitrine e continua guardado no seu catálogo." marcado={f.active} aoMudar={v => por("active", v)} />
      </fieldset>
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" disabled={ocupado}>{ocupado ? "Salvando…" : produto ? "Salvar mudanças" : "Cadastrar produto"}</Botao>
        <Botao variante="claro" disabled={ocupado} onClick={aoFechar}>Cancelar</Botao>
      </div>
    </form>
  </Janela>;
}
