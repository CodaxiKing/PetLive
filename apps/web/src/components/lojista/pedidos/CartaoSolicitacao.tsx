"use client";
// Uma solicitação vista pela loja: o que foi pedido, por quem, quanto e o que dá para fazer agora.
import type { ReactNode } from "react";
import { Aviso, Botao, Etiqueta } from "@/components/lojista/ui";
import { dataHora, prazo, reais } from "@/lib/lojista/formato";
import type { Solicitacao } from "@/lib/lojista/painel";
import { acoesDaSolicitacao, type Acao } from "./acoes";
import { detalhesDoServico, quandoDoServico, quemPediu, statusDaSolicitacao } from "./rotulos";

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return <div className="flex flex-wrap gap-x-2 text-sm"><dt className="font-semibold text-cinza">{rotulo}:</dt><dd className="min-w-0 break-words">{children}</dd></div>;
}
function Valor({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  return <div className={`flex justify-between gap-6 ${forte ? "border-t border-borda pt-2 text-base font-bold" : "text-sm text-cinza"}`}><dt>{rotulo}</dt><dd>{valor}</dd></div>;
}

export function formaDePagamento(s: Pick<Solicitacao, "pago" | "pay_method">): string {
  if (s.pago) return "Pago por Pix no app";
  // Pix que já não consta como pago: o pedido foi encerrado e o valor voltou (ou está voltando) para o tutor.
  return s.pay_method === "pix_app" ? "Pix no app, valor devolvido ao tutor" : "Paga na loja";
}

export function CartaoSolicitacao({ s, agora, ocupado, erro, aoAgir }: {
  s: Solicitacao; agora: number;
  /** Uma mudança desta solicitação está sendo enviada: os botões ficam parados. */
  ocupado: boolean; erro: string | null; aoAgir: (acao: Acao) => void;
}) {
  const status = statusDaSolicitacao(s.status, s);
  const quem = quemPediu(s);
  const acoes = acoesDaSolicitacao(s);
  const servico = s.kind === "servico";
  const detalhes = servico ? detalhesDoServico(s.extras) : null;
  const vence = s.status === "enviada" ? prazo(s.expira_em, agora) : null;
  return <article aria-label={`Solicitação nº ${s.numero}`} className="rounded-[28px] bg-white p-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold">Nº {s.numero}</h2>
        <p className="mt-1 text-sm text-cinza">{servico ? "Serviço" : s.fulfillment === "entrega" ? "Produtos para entrega" : "Produtos para retirada"} · recebida em {dataHora(s.criado_em)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {vence ? <Etiqueta tipo={vence === "vencido" ? "erro" : "alerta"}>{vence === "vencido" ? "Prazo de resposta vencido" : `Vence ${vence}`}</Etiqueta> : null}
        <Etiqueta tipo={status.tom}>{status.nome}</Etiqueta>
      </div>
    </header>

    <div className="mt-5 grid gap-6 md:grid-cols-[1fr_260px]">
      <div className="min-w-0 space-y-4">
        {servico ? <div>
          <p className="font-bold">{s.servico?.name ?? s.itens[0]?.nome ?? "Serviço"}</p>
          <dl className="mt-2 space-y-1">
            {quandoDoServico(s).map(l => <Linha key={l.rotulo} rotulo={l.rotulo}>{l.valor}</Linha>)}
            {detalhes?.duracao ? <Linha rotulo="Duração">{detalhes.duracao} min</Linha> : null}
            {detalhes?.extras.length ? <Linha rotulo="Extras">{detalhes.extras.map(e => `${e.nome} (${reais(e.price_cents)}${e.por_dia ? " por dia" : ""})`).join("; ")}</Linha> : null}
          </dl>
        </div> : <ul className="space-y-2">
          {s.itens.map((i, n) => <li key={n} className="flex justify-between gap-4 text-sm">
            <span className="min-w-0 break-words"><span className="font-bold">{i.qty} ×</span> {i.nome} <span className="text-cinza">({reais(i.unit_cents)} cada)</span></span>
            <span className="shrink-0 font-semibold">{reais(i.unit_cents * i.qty)}</span>
          </li>)}
        </ul>}

        <dl className="space-y-1">
          {quem ? <Linha rotulo="Para">{quem}</Linha> : null}
          {s.fulfillment ? <Linha rotulo="Como">{s.fulfillment === "entrega" ? "Entrega" : "Retirada na loja"}</Linha> : null}
          {s.endereco ? <Linha rotulo={s.fulfillment === "entrega" ? "Endereço de entrega" : s.servico?.modelo === "passeio" ? "Endereço de busca" : "Endereço"}>{s.endereco}</Linha> : null}
          <Linha rotulo="Pagamento">{formaDePagamento(s)}</Linha>
        </dl>

        {s.message ? <div className="rounded-2xl bg-suave px-4 py-3 text-sm"><p className="text-xs font-bold text-cinza">Recado do tutor</p><p className="mt-1 whitespace-pre-wrap break-words">{s.message}</p></div> : null}
        {s.motivo ? <div className="rounded-2xl bg-suave px-4 py-3 text-sm"><p className="text-xs font-bold text-cinza">Motivo informado</p><p className="mt-1 whitespace-pre-wrap break-words">{s.motivo}</p></div> : null}
      </div>

      <dl className="space-y-2 self-start rounded-2xl bg-suave p-4">
        <Valor rotulo="Subtotal" valor={reais(s.subtotal_cents)} />
        {s.fulfillment === "entrega" || s.delivery_fee_cents > 0 ? <Valor rotulo="Entrega" valor={s.delivery_fee_cents > 0 ? reais(s.delivery_fee_cents) : "Grátis"} /> : null}
        {s.discount_cents > 0 ? <Valor rotulo="Desconto" valor={`- ${reais(s.discount_cents)}`} /> : null}
        <Valor rotulo="Total" valor={reais(s.total_cents)} forte />
      </dl>
    </div>

    {erro ? <div className="mt-4"><Aviso tipo="erro">{erro}</Aviso></div> : null}
    {acoes.length ? <div className="mt-5 flex flex-wrap items-center gap-2">
      {acoes.map(a => <Botao key={a.para} variante={a.variante} disabled={ocupado} onClick={() => aoAgir(a)}>{a.nome}</Botao>)}
      {ocupado ? <span role="status" className="text-sm text-cinza">Enviando…</span> : null}
    </div> : null}

    {s.eventos.length ? <details className="mt-5 border-t border-borda pt-4 text-sm">
      <summary className="cursor-pointer font-bold text-cinza hover:text-tinta">Histórico</summary>
      <ol className="mt-3 space-y-2">
        {s.eventos.map((e, n) => <li key={n} className="flex flex-wrap gap-x-3">
          <span className="w-28 shrink-0 text-cinza">{dataHora(e.at)}</span>
          <span className="min-w-0 break-words"><span className="font-semibold">{statusDaSolicitacao(e.status, s).nome}</span>{e.reason ? <span className="text-cinza">: {e.reason}</span> : null}</span>
        </li>)}
      </ol>
    </details> : null}
  </article>;
}
