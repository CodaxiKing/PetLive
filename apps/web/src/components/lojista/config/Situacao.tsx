"use client";
import Link from "next/link";
import { CHECKLIST_LOJA, STATUS_LOJA } from "@/lib/lojista/acesso";
import { enviarParaAnalise, marcarEmergencia24h, type Painel, type StatusLoja } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";
import { useState } from "react";
import { Aviso, Botao, Cartao, Chave, Etiqueta } from "../ui";
import { useSalvar, type PropsSecao } from "./comum";

type Item = keyof typeof CHECKLIST_LOJA;
/** Onde cada item do checklist se resolve. */
const ONDE: Record<Item, string> = {
  dados: "#dados", endereco: "#endereco", contato: "#dados", documentos: "#documentos",
  catalogo: "/lojista/catalogo", horarios: "#horarios", canal: "#entrega",
};
const COR: Record<StatusLoja, "info" | "ok" | "alerta" | "erro" | "neutro"> = {
  rascunho: "neutro", em_analise: "info", aprovada: "ok", correcao_pedida: "alerta", recusada: "erro", suspensa: "erro",
};
const EXPLICA: Record<StatusLoja, string> = {
  rascunho: "A loja ainda não aparece para os tutores. Complete o cadastro e envie para análise.",
  em_analise: "A equipe do PetLive está conferindo o cadastro. Você recebe o retorno por aqui.",
  aprovada: "A loja está aprovada e aparece para os tutores.",
  correcao_pedida: "A equipe do PetLive pediu ajustes. Corrija o que foi apontado e envie de novo.",
  recusada: "O cadastro foi recusado. Fale com o suporte do PetLive se achar que houve engano.",
  suspensa: "A loja está suspensa e não aparece para os tutores. Fale com o suporte do PetLive.",
};

/** Status, checklist e o envio para análise. `aoEnviar` relê as lojas da conta (o status muda). */
export function Situacao({ painel, aoEnviar }: { painel: Painel; aoEnviar: () => void }) {
  const { loja, checklist, papel } = painel;
  const salvar = useSalvar();
  const itens = Object.keys(CHECKLIST_LOJA) as Item[];
  const faltam = itens.filter(i => !checklist[i]);
  const podeEnviar = loja.status === "rascunho" || loja.status === "correcao_pedida";

  async function enviar() {
    const certo = await salvar.executar(async () => { await enviarParaAnalise(supabaseLojista(), loja.id); return "Cadastro enviado para análise."; });
    if (certo) aoEnviar();
  }

  return <Cartao titulo="Situação do cadastro" acao={<Etiqueta tipo={COR[loja.status]}>{STATUS_LOJA[loja.status]}</Etiqueta>}>
    <p className="text-sm text-cinza">{EXPLICA[loja.status]}</p>
    {loja.motivo_status ? <div className="mt-4"><Aviso tipo="alerta">Recado da equipe do PetLive: {loja.motivo_status}</Aviso></div> : null}
    <ul className="mt-5 grid gap-3 md:grid-cols-2">
      {itens.map(i => <li key={i} className="flex items-center justify-between gap-3 rounded-2xl bg-suave px-4 py-3 text-sm">
        <span>{CHECKLIST_LOJA[i]}</span>
        {checklist[i] ? <Etiqueta tipo="ok">Pronto</Etiqueta>
          : <span className="flex items-center gap-2"><Etiqueta tipo="alerta">Falta</Etiqueta>
            {ONDE[i].startsWith("#") ? <a href={ONDE[i]} className="text-xs font-bold text-azul-escuro underline">Resolver</a>
              : <Link href={ONDE[i]} className="text-xs font-bold text-azul-escuro underline">Resolver</Link>}</span>}
      </li>)}
    </ul>
    {podeEnviar ? <div className="mt-5 flex flex-col items-start gap-3">
      {papel === "owner" ? <>
        <Botao onClick={() => { void enviar(); }} disabled={salvar.ocupado || faltam.length > 0}>{salvar.ocupado ? "Enviando…" : "Enviar para análise"}</Botao>
        {faltam.length ? <p className="text-sm text-cinza">Para enviar, falta completar: {faltam.map(i => CHECKLIST_LOJA[i]).join(", ")}.</p> : null}
      </> : <p className="text-sm text-cinza">Só o responsável pela loja envia o cadastro para análise.</p>}
      {salvar.recado ? <Aviso tipo={salvar.recado.tipo}>{salvar.recado.texto}</Aviso> : null}
    </div> : null}
  </Cartao>;
}

/** Só clínicas: aparecer para tutores em emergência. O servidor grava na hora. */
export function Emergencia({ painel, podeEditar }: Pick<PropsSecao, "painel" | "podeEditar">) {
  const [marcado, setMarcado] = useState(painel.loja.emergencia_24h);
  const salvar = useSalvar();
  function mudar(novo: boolean) {
    void salvar.executar(async () => {
      await marcarEmergencia24h(supabaseLojista(), painel.loja.id, novo); setMarcado(novo);
      return novo ? "Emergência 24 h ligada." : "Emergência 24 h desligada.";
    });
  }
  return <Cartao titulo="Emergência 24 h" descricao="Para clínicas que atendem urgência a qualquer hora.">
    <Chave rotulo="Atendemos emergência 24 horas" marcado={marcado} aoMudar={mudar} disabled={!podeEditar || salvar.ocupado}
      ajuda="Com isto ligado, a clínica aparece para tutores em emergência e recebe o aviso de quem está a caminho. A mudança vale na hora." />
    {salvar.recado ? <div className="mt-4"><Aviso tipo={salvar.recado.tipo}>{salvar.recado.texto}</Aviso></div> : null}
  </Cartao>;
}
