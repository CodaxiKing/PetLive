"use client";
// Minha conta: o modelo de negócio (o mesmo perguntado no primeiro login), as
// lojas da conta e a sessão.
import Link from "next/link";
import { useState } from "react";
import { EscolherModelo } from "@/components/lojista/EscolherModelo";
import { useLojaPainel } from "@/components/lojista/PainelLojista";
import { Aviso, Cabecalho, Cartao, Etiqueta } from "@/components/lojista/ui";
import { PAPEL_LOJA, STATUS_LOJA, TIPO_LOJA } from "@/lib/lojista/acesso";
import { PORTES, RAMOS } from "@/lib/lojista/modelo";

export default function MinhaConta() {
  const { conta, lojas, usuario, recursos, atualizar, selecionar } = useLojaPainel();
  const [editando, setEditando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const proprias = lojas.filter(l => l.role === "owner").length;
  return <>
    <Cabecalho sobre="Minha conta" titulo="Seu negócio no PetLive" />
    <div className="flex flex-col gap-5">
      <Cartao titulo="Modelo de negócio" descricao="Define quantas lojas cabem na conta e quais menus aparecem no painel."
        acao={!editando ? <button onClick={() => { setEditando(true); setSalvo(false); }} className="rounded-full border border-borda px-5 py-2 text-sm font-bold">Mudar</button> : null}>
        {salvo ? <div className="mb-4"><Aviso tipo="ok">Modelo atualizado. Os menus já seguem a nova escolha.</Aviso></div> : null}
        {editando ? <>
          <EscolherModelo conta={conta} rotuloBotao="Salvar modelo" aoSalvar={() => { setEditando(false); setSalvo(true); atualizar(); }} />
          <button onClick={() => setEditando(false)} className="mt-4 text-sm font-semibold text-cinza underline">Cancelar</button>
        </> : <dl className="grid gap-4 text-sm md:grid-cols-3">
          <div><dt className="text-cinza">Tamanho</dt><dd className="mt-1 font-bold">{conta.porte ? PORTES[conta.porte].nome : "Não definido"}</dd></div>
          <div><dt className="text-cinza">O que oferece</dt><dd className="mt-1 flex flex-wrap gap-1.5">{conta.ramos.map(r => <Etiqueta key={r} tipo="info">{RAMOS[r].nome}</Etiqueta>)}</dd></div>
          <div><dt className="text-cinza">Lojas</dt><dd className="mt-1 font-bold">{proprias} de {conta.limite_lojas}</dd></div>
        </dl>}
      </Cartao>

      <Cartao titulo={conta.porte === "autonomo" ? "Meu perfil de atendimento" : "Lojas desta conta"}
        acao={recursos.novaLoja ? <Link href="/lojista/lojas/nova" className="rounded-full bg-tinta px-5 py-2 text-sm font-bold text-white">{lojas.length ? "Cadastrar outra" : "Cadastrar"}</Link> : null}>
        {lojas.length === 0 ? <p className="text-sm text-cinza">Nenhuma loja cadastrada ainda.</p> :
          <ul className="flex flex-col divide-y divide-borda">{lojas.map(l => <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><p className="font-bold">{l.name}</p><p className="text-xs text-cinza">{TIPO_LOJA[l.kind]} · {PAPEL_LOJA[l.role]}</p></div>
            <div className="flex items-center gap-3"><Etiqueta tipo={l.status === "aprovada" ? "ok" : l.status === "recusada" || l.status === "suspensa" ? "erro" : "alerta"}>{STATUS_LOJA[l.status]}</Etiqueta>
              <Link href="/lojista" onClick={() => selecionar(l.id)} className="text-sm font-bold underline">Abrir</Link></div>
          </li>)}</ul>}
        {!recursos.novaLoja && conta.porte !== "rede" ? <p className="mt-4 text-xs text-cinza">Para cadastrar mais de uma loja, mude o modelo para “{PORTES.rede.nome}”.</p> : null}
        {!recursos.novaLoja && conta.porte === "rede" ? <p className="mt-4 text-xs text-cinza">Esta conta chegou ao limite de {conta.limite_lojas} lojas. Fale com o suporte para ampliar.</p> : null}
      </Cartao>

      <Cartao titulo="Acesso">
        <dl className="text-sm"><dt className="text-cinza">E-mail da conta</dt><dd className="mt-1 break-all font-bold">{usuario.email || "Sem e-mail"}</dd></dl>
        <p className="mt-4 text-xs leading-relaxed text-cinza">É a mesma conta do app PetLive. Para trocar a senha ou o e-mail, use o app. Para sair, use o botão do menu.</p>
      </Cartao>
    </div>
  </>;
}
