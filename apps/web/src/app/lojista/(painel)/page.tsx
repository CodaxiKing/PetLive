"use client";
// Visão geral: o que pede atenção agora, os números dos últimos 30 dias e o
// que falta no cadastro da loja escolhida.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLojaPainel } from "@/components/lojista/PainelLojista";
import { Aviso, Cabecalho, Carregando, Cartao, ErroDeCarga, Etiqueta, Numero, Vazio } from "@/components/lojista/ui";
import { CHECKLIST_LOJA, PAPEL_LOJA, STATUS_LOJA, TIPO_LOJA } from "@/lib/lojista/acesso";
import { reais } from "@/lib/lojista/formato";
import { PORTES } from "@/lib/lojista/modelo";
import { carregarPainel, mensagemDoErro, type Painel } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";

const TEXTO_STATUS = {
  rascunho: "Complete o cadastro e envie para análise. A loja só aparece para os tutores depois de aprovada.",
  em_analise: "Nossa equipe está conferindo os dados. Você pode ir montando o catálogo enquanto isso.",
  aprovada: "Sua loja aparece para os tutores no app.",
  correcao_pedida: "Nossa equipe pediu um ajuste antes de aprovar. Corrija e envie de novo.",
  recusada: "O cadastro não foi aprovado. Fale com o suporte se quiser rever.",
  suspensa: "A loja está fora do ar no app. Fale com o suporte.",
} as const;
const COR_STATUS = { rascunho: "alerta", em_analise: "info", aprovada: "ok", correcao_pedida: "alerta", recusada: "erro", suspensa: "erro" } as const;

type Estado = { tipo: "carregando" } | { tipo: "erro"; mensagem: string } | { tipo: "pronto"; painel: Painel };

export default function VisaoLoja() {
  const { loja, conta, recursos } = useLojaPainel();
  const [estado, setEstado] = useState<Estado>({ tipo: "carregando" });
  const [tentativa, setTentativa] = useState(0);
  const lojaId = loja?.id ?? null;
  useEffect(() => {
    if (!lojaId) return;
    let vivo = true;
    void (async () => {
      await Promise.resolve();
      if (!vivo) return;
      setEstado({ tipo: "carregando" });
      try {
        const painel = await carregarPainel(supabaseLojista(), lojaId);
        if (vivo) setEstado({ tipo: "pronto", painel });
      } catch (e) { if (vivo) setEstado({ tipo: "erro", mensagem: mensagemDoErro(e, "Não foi possível carregar a loja.") }); }
    })();
    return () => { vivo = false; };
  }, [lojaId, tentativa]);

  if (!loja) return <>
    <Cabecalho sobre="Visão geral" titulo="Vamos cadastrar sua loja" />
    <Vazio titulo={conta.porte === "autonomo" ? "Crie seu perfil de atendimento" : "Nenhuma loja nesta conta ainda"}
      texto={conta.porte === "autonomo"
        ? "É por ele que os tutores encontram seus serviços e pedem horário. Leva poucos minutos: seus dados, onde você atende e o que oferece."
        : "O cadastro leva poucos minutos: dados da loja, endereço, horários e o que você vende. Depois nossa equipe confere e a loja entra no app."}>
      <Link href="/lojista/lojas/nova" className="rounded-full bg-tinta px-6 py-3 text-sm font-bold text-white">{conta.porte === "autonomo" ? "Criar meu perfil" : "Cadastrar loja"}</Link>
      <p className="text-xs text-cinza">Modelo da conta: {conta.porte ? PORTES[conta.porte].nome : "não definido"}. <Link href="/lojista/conta" className="underline">Mudar</Link></p>
    </Vazio>
  </>;

  if (estado.tipo === "carregando") return <><Cabecalho sobre="Visão geral" titulo={loja.name} /><Carregando /></>;
  if (estado.tipo === "erro") return <><Cabecalho sobre="Visão geral" titulo={loja.name} /><ErroDeCarga mensagem={estado.mensagem} aoTentar={() => setTentativa(n => n + 1)} /></>;

  const { painel } = estado;
  const { numeros: n, loja: dados, checklist } = painel;
  const faltam = (Object.keys(CHECKLIST_LOJA) as (keyof typeof CHECKLIST_LOJA)[]).filter(k => !checklist[k]);
  const aprovada = dados.status === "aprovada";
  const situacao = <section className="mt-8 first:mt-0">
    <div className={`grid gap-4 ${faltam.length || !aprovada ? "md:grid-cols-[1.2fr_1fr]" : ""}`}>
      <Cartao className={aprovada ? "!bg-verde-fundo" : "!bg-azul-fundo"}>
        <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold">Situação do cadastro</p><Etiqueta tipo={COR_STATUS[dados.status]}>{STATUS_LOJA[dados.status]}</Etiqueta></div>
        <p className="mt-3 text-sm leading-relaxed">{TEXTO_STATUS[dados.status]}</p>
        {dados.motivo_status ? <p className="mt-3 rounded-2xl bg-white/70 p-3 text-sm"><b>Recado da equipe:</b> {dados.motivo_status}</p> : null}
        {aprovada ? <p className="mt-3 text-sm">{!dados.is_open ? "Você pausou o recebimento de pedidos." : dados.aberta_agora ? "Aberta agora, recebendo pedidos." : "Fechada neste horário."}
          {dados.rating_count > 0 ? ` Nota ${String(dados.rating_avg).replace(".", ",")} em ${dados.rating_count} ${dados.rating_count === 1 ? "avaliação" : "avaliações"}.` : " Ainda sem avaliações."}</p> : null}
        {!aprovada && dados.status !== "em_analise" ? <Link href="/lojista/configuracoes" className="mt-4 inline-block rounded-full bg-tinta px-5 py-2.5 text-sm font-bold text-white">{faltam.length ? "Completar cadastro" : "Revisar e enviar"}</Link> : null}
      </Cartao>
      {faltam.length || !aprovada ? <Cartao titulo="Cadastro da loja" descricao={faltam.length ? `Falta completar ${faltam.length} de ${Object.keys(CHECKLIST_LOJA).length} itens.` : "Tudo preenchido."}>
        <ul className="grid gap-2 text-sm sm:grid-cols-2">{(Object.keys(CHECKLIST_LOJA) as (keyof typeof CHECKLIST_LOJA)[]).map(k =>
          <li key={k} className="flex items-center gap-2"><span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${checklist[k] ? "bg-verde-fundo text-verde-texto" : "bg-amarelo-fundo text-amarelo-texto"}`}>{checklist[k] ? "✓" : "!"}</span>
            <span className={checklist[k] ? "text-cinza" : "font-semibold"}>{CHECKLIST_LOJA[k]}<span className="sr-only">{checklist[k] ? ": feito" : ": falta"}</span></span></li>)}</ul>
      </Cartao> : null}
    </div>
  </section>;
  const agora = <section className="mt-8 first:mt-0">
    <h2 className="mb-3 text-lg font-bold">Agora</h2>
    {n.aguardando > 0 ? <div className="mb-4"><Aviso tipo="alerta">{n.aguardando === 1 ? "1 solicitação espera" : `${n.aguardando} solicitações esperam`} sua resposta. Sem resposta no prazo, o pedido expira e o tutor é avisado. <Link href="/lojista/solicitacoes" className="font-bold underline">Responder agora</Link></Aviso></div> : null}
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Link href="/lojista/solicitacoes"><Numero valor={n.aguardando} legenda="Aguardando sua resposta" destaque={n.aguardando > 0} /></Link>
      <Link href="/lojista/solicitacoes"><Numero valor={n.abertos} legenda="Em atendimento" /></Link>
      {recursos.agenda ? <Link href="/lojista/agenda"><Numero valor={n.hoje} legenda="Reservas de hoje" /></Link> : null}
      {recursos.produtos ? <Link href="/lojista/catalogo"><Numero valor={n.estoque_baixo} legenda="Produtos com estoque baixo" destaque={n.estoque_baixo > 0} /></Link> : null}
    </div>
  </section>;
  return <>
    <Cabecalho sobre="Visão geral" titulo={dados.name}>
      <Etiqueta tipo="neutro">{TIPO_LOJA[dados.kind]}</Etiqueta><Etiqueta tipo="neutro">{PAPEL_LOJA[painel.papel]}</Etiqueta>
      <button onClick={() => setTentativa(x => x + 1)} className="rounded-full bg-white px-5 py-2.5 text-sm font-bold">Atualizar</button>
    </Cabecalho>

    {/* Loja no ar: primeiro o que espera resposta. Antes disso, o que falta para aprovar. */}
    {aprovada ? <>{agora}{situacao}</> : <>{situacao}{agora}</>}

    <h2 className="mb-3 mt-8 text-lg font-bold">Últimos 30 dias</h2>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Numero valor={n.concluidos_30d} legenda="Pedidos e atendimentos concluídos" />
      {n.faturamento_30d_cents !== null ? <Numero valor={reais(n.faturamento_30d_cents)} legenda="Valor dos concluídos" /> : null}
      {recursos.produtos ? <Numero valor={n.produtos_ativos} legenda="Produtos ativos" /> : null}
      {recursos.servicos ? <Numero valor={n.servicos_ativos} legenda="Serviços ativos" /> : null}
    </div>
    {n.faturamento_30d_cents !== null ? <p className="mt-3 text-xs text-cinza">O valor soma os pedidos concluídos, pagos no app ou na loja. Não desconta taxas.</p> : null}
  </>;
}
