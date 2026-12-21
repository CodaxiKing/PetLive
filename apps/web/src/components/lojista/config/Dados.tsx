"use client";
import { useState } from "react";
import { OFERECE_LOJA } from "@/lib/lojista/acesso";
import { documento } from "@/lib/lojista/formato";
import { RAMOS, ramosDoPorte, type ContaLojista, type Ramo } from "@/lib/lojista/modelo";
import { atualizarLoja } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";
import { Campo, Cartao, Entrada, Selecao } from "../ui";
import { Rodape, telefone, useSalvar, type PropsSecao } from "./comum";

type Oferece = keyof typeof OFERECE_LOJA;

/** `aoMudarMenus` relê as lojas da conta: o tipo e o que a loja oferece decidem os menus. */
export function Dados({ painel, podeEditar, aoSalvar, conta, aoMudarMenus }: PropsSecao & { conta: ContaLojista; aoMudarMenus: () => void }) {
  const { loja } = painel;
  const [nome, setNome] = useState(loja.name);
  const [kind, setKind] = useState<Ramo>(loja.kind);
  const [oferece, setOferece] = useState<Oferece>(loja.oferece);
  const [responsavel, setResponsavel] = useState(loja.responsavel ?? "");
  const [fone, setFone] = useState((loja.phone ?? "").replace(/\D/g, ""));
  const [erros, setErros] = useState<{ nome?: string; fone?: string }>({});
  const salvar = useSalvar();

  const autonomo = conta.porte === "autonomo";
  // O tipo atual sempre aparece, mesmo que o modelo da conta não o ofereça mais.
  const possiveis = ramosDoPorte(conta.porte ?? "unica");
  const tipos = (Object.keys(RAMOS) as Ramo[]).filter(r => possiveis.includes(r) || r === loja.kind);
  const daConta = tipos.filter(r => conta.ramos.includes(r));
  const outros = tipos.filter(r => !conta.ramos.includes(r));
  // Autônomo só oferece serviços; se a loja já está assim, não há o que escolher.
  const ofereceTravado = autonomo && loja.oferece === "servicos";

  async function gravar() {
    const novos: typeof erros = {};
    const nomeLimpo = nome.trim();
    if (nomeLimpo.length < 2 || nomeLimpo.length > 80) novos.nome = "O nome precisa ter de 2 a 80 letras.";
    if (fone && fone.length !== 10 && fone.length !== 11) novos.fone = "Digite o telefone com DDD: 10 ou 11 números.";
    setErros(novos);
    if (novos.nome || novos.fone) { salvar.falhar("Confira os campos marcados."); return; }
    // Nome, tipo e oferta aparecem no cabeçalho e nos menus do painel, que só mudam relendo as lojas da conta.
    const mudouMenus = kind !== loja.kind || oferece !== loja.oferece || nomeLimpo !== loja.name;
    // Quem passa a vender produtos precisa de retirada ou entrega ligada; sem nenhuma, a retirada entra junto.
    const ligarRetirada = oferece !== "servicos" && !loja.pickup_enabled && !loja.delivery_enabled;
    const certo = await salvar.executar(async () => {
      await atualizarLoja(supabaseLojista(), loja.id, { name: nomeLimpo, kind, oferece, responsavel: responsavel.trim(), phone: fone, ...(ligarRetirada ? { pickup_enabled: true } : {}) });
      if (!mudouMenus) await aoSalvar();
      return ligarRetirada ? "Salvo. A retirada na loja foi ligada, porque quem vende produtos precisa de retirada ou entrega." : "Dados salvos.";
    });
    if (certo && mudouMenus) aoMudarMenus();
  }

  return <Cartao titulo="Dados" descricao="O que os tutores veem sobre a loja e como falar com ela.">
    <fieldset disabled={!podeEditar || salvar.ocupado} className="grid gap-4 md:grid-cols-2">
      <Campo rotulo="Nome da loja" erro={erros.nome} className="md:col-span-2">
        <Entrada value={nome} onChange={e => setNome(e.target.value)} maxLength={80} />
      </Campo>
      <Campo rotulo="Tipo" ajuda={kind !== loja.kind ? "Ao salvar, os menus do painel mudam para este tipo." : RAMOS[kind].descricao}>
        <Selecao value={kind} onChange={e => setKind(e.target.value as Ramo)}>
          {daConta.length ? <optgroup label="Do seu negócio">{daConta.map(r => <option key={r} value={r}>{RAMOS[r].nome}</option>)}</optgroup> : null}
          {outros.length ? <optgroup label="Outros tipos">{outros.map(r => <option key={r} value={r}>{RAMOS[r].nome}</option>)}</optgroup> : null}
        </Selecao>
      </Campo>
      <Campo rotulo="O que a loja oferece" ajuda={ofereceTravado ? "Quem trabalha por conta própria oferece só serviços." : oferece !== loja.oferece ? "Ao salvar, os menus do painel mudam. O que já está cadastrado não é apagado." : "Define os menus do painel: produtos, serviços ou os dois."}>
        <Selecao value={oferece} onChange={e => setOferece(e.target.value as Oferece)} disabled={ofereceTravado}>
          {(Object.keys(OFERECE_LOJA) as Oferece[]).filter(o => !autonomo || o === "servicos" || o === loja.oferece).map(o => <option key={o} value={o}>{OFERECE_LOJA[o]}</option>)}
        </Selecao>
      </Campo>
      <Campo rotulo="Nome do responsável">
        <Entrada value={responsavel} onChange={e => setResponsavel(e.target.value)} maxLength={120} autoComplete="name" />
      </Campo>
      <Campo rotulo="Telefone da loja" erro={erros.fone} ajuda="Com DDD. É o contato que o cadastro pede.">
        <Entrada value={telefone(fone)} onChange={e => setFone(e.target.value.replace(/\D/g, "").slice(0, 11))} inputMode="tel" autoComplete="tel" placeholder="(11) 91234-5678" />
      </Campo>
      {loja.documento ? <Campo rotulo="CNPJ ou CPF" ajuda="Não dá para mudar por aqui. Se estiver errado, fale com o suporte do PetLive.">
        <Entrada value={documento(loja.documento)} readOnly disabled />
      </Campo> : null}
    </fieldset>
    <Rodape salvar={salvar} aoSalvar={() => { void gravar(); }} podeEditar={podeEditar} />
  </Cartao>;
}
