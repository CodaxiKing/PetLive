"use client";
// A pergunta do modelo de negócio: o tamanho (quantas lojas) e o que a conta
// vende. Aparece no primeiro login, antes do painel, e em Minha conta.
import { useState } from "react";
import { PORTES, RAMOS, ramosDoPorte, resumoDoModelo, type ContaLojista, type Porte, type Ramo } from "@/lib/lojista/modelo";
import { mensagemDoErro, salvarModelo } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";
import { Aviso, Botao } from "./ui";

export function EscolherModelo({ conta, aoSalvar, rotuloBotao = "Continuar" }: { conta: ContaLojista; aoSalvar: (c: ContaLojista) => void; rotuloBotao?: string }) {
  const [porte, setPorte] = useState<Porte | null>(conta.porte);
  const [ramos, setRamos] = useState<Ramo[]>(conta.ramos);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const possiveis = porte ? ramosDoPorte(porte) : [];
  // Ao trocar o porte, some o que não combina com ele (autônomo não tem vitrine de petshop).
  const escolhidos = ramos.filter(r => possiveis.includes(r));
  const mudou = porte !== conta.porte || escolhidos.join() !== conta.ramos.join();

  async function salvar() {
    if (!porte || !escolhidos.length || ocupado) return;
    setOcupado(true); setErro(null);
    try { aoSalvar(await salvarModelo(supabaseLojista(), porte, escolhidos)); }
    catch (e) { setErro(mensagemDoErro(e)); }
    finally { setOcupado(false); }
  }

  return <div className="flex flex-col gap-7">
    <fieldset disabled={ocupado}>
      <legend className="text-lg font-bold">Qual é o tamanho do seu negócio?</legend>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {(Object.keys(PORTES) as Porte[]).map(p => <label key={p} className={`flex cursor-pointer flex-col gap-1 rounded-[22px] border-2 p-5 ${porte === p ? "border-azul-escuro bg-azul-fundo" : "border-borda bg-white hover:border-azul"}`}>
          <input type="radio" name="porte" value={p} checked={porte === p} onChange={() => setPorte(p)} className="sr-only" />
          <span className="font-bold">{PORTES[p].nome}</span><span className="text-sm text-cinza">{PORTES[p].descricao}</span>
        </label>)}
      </div>
    </fieldset>

    {porte ? <fieldset disabled={ocupado}>
      <legend className="text-lg font-bold">O que você oferece?</legend>
      <p className="mt-1 text-sm text-cinza">Marque tudo que se aplica. Isso liga os menus certos no painel.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {possiveis.map(r => { const marcado = escolhidos.includes(r); return <label key={r} className={`flex cursor-pointer items-start gap-3 rounded-[22px] border-2 p-4 ${marcado ? "border-azul-escuro bg-azul-fundo" : "border-borda bg-white hover:border-azul"}`}>
          <input type="checkbox" checked={marcado} onChange={e => setRamos(e.target.checked ? [...escolhidos, r] : escolhidos.filter(x => x !== r))} className="mt-0.5 size-5 shrink-0 accent-azul-escuro" />
          <span><span className="block font-bold">{RAMOS[r].nome}</span><span className="text-sm text-cinza">{RAMOS[r].descricao}</span></span>
        </label>; })}
      </div>
    </fieldset> : null}

    {porte && escolhidos.length ? <div className="rounded-[22px] bg-suave p-5">
      <p className="text-sm font-bold">Com essa escolha, seu painel tem:</p>
      <ul className="mt-2 flex flex-col gap-1 text-sm text-cinza">{resumoDoModelo(porte, escolhidos).map(l => <li key={l}>• {l}</li>)}</ul>
      <p className="mt-3 text-xs text-cinza">Você pode mudar isso depois, em Minha conta.</p>
    </div> : null}

    {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
    <div><Botao onClick={salvar} disabled={!porte || !escolhidos.length || ocupado || (conta.definido && !mudou)}>{ocupado ? "Salvando…" : rotuloBotao}</Botao></div>
  </div>;
}
