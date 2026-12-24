"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { GraficoBarras } from "@/components/admin/Graficos";
import { Cabecalho, numero, useAdmin } from "@/components/admin/Painel";
import { Erro, Esqueleto, Segmentos, SITUACOES, Situacao } from "@/components/admin/Pecas";
import { baixarCsv, PERIODOS, reais, rotuloDoDia, type Monitor } from "@/lib/admin/dinheiro";
import { rpcAdmin } from "@/lib/admin/supabase";
import { HistoricoMensal } from "./HistoricoMensal";
import { Movimentos } from "./Movimentos";

const TODO_MINUTO = 60_000;

/**
 * Financeiro: o dinheiro num lugar só. Quanto entrou, o que ainda está ativo,
 * o que está em risco e quem saiu, com o extrato embaixo. Atualiza sozinho a
 * cada minuto enquanto a aba está à vista.
 */
export default function FinanceiroPagina() {
  const admin = useAdmin();
  if (!["super", "financeiro", "leitura"].includes(admin.papel)) return <Erro>Sua função não permite ver o financeiro.</Erro>;
  return <Financeiro />;
}

function Financeiro() {
  const [dias, setDias] = useState(30);
  const [vez, setVez] = useState(0);
  const [dados, setDados] = useState<Monitor | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const atualizar = useCallback(() => setVez((v) => v + 1), []);

  useEffect(() => {
    let vivo = true;
    rpcAdmin<Monitor>("admin_monitor", { p_dias: dias }).then(
      (d) => { if (vivo) { setDados(d); setErro(null); } },
      (e: Error) => { if (vivo) setErro(e.message); },
    );
    return () => { vivo = false; };
  }, [dias, vez]);

  useEffect(() => {
    const relogio = setInterval(() => { if (document.visibilityState === "visible") atualizar(); }, TODO_MINUTO);
    return () => clearInterval(relogio);
  }, [atualizar]);

  function exportar() {
    if (!dados) return;
    baixarCsv(`petlive-financeiro-${dados.dias}-dias`, [
      ["Início", "Recebido", "Devolvido", "Assinantes que entraram", "Assinantes que saíram"],
      ...dados.serie.map((s) => [s.dia, s.recebido / 100, s.estornado / 100, s.entraram, s.sairam]),
    ]);
  }

  return (
    <>
      <Cabecalho titulo="Financeiro" subtitulo="Quanto entrou, o que está ativo e o que saiu">
        {dados ? <span className="admin-atualizado">Atualizado às {new Date(dados.gerado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span> : null}
        <button type="button" className="admin-botao" onClick={atualizar}>Atualizar</button>
        <button type="button" className="admin-botao" onClick={exportar} disabled={!dados}>Exportar CSV</button>
        <Segmentos rotulo="Período" valor={dias} opcoes={PERIODOS.map((p) => ({ valor: p.dias, rotulo: p.rotulo }))} aoMudar={setDias} />
      </Cabecalho>
      {erro ? <div className="mb-4"><Erro tentar={atualizar}>Não foi possível ler o financeiro. {erro}</Erro></div> : null}
      {dados ? (
        <div className={`admin-pilha ${dados.dias === dias ? "" : "admin-carregando"}`} aria-busy={dados.dias !== dias}>
          <Resumo d={dados} />
        </div>
      ) : erro ? null : (
        <div className="admin-grade admin-grade-larga"><Esqueleto linhas={4} altura={420} /><Esqueleto linhas={5} altura={420} /></div>
      )}
      <Movimentos dias={dias} vez={vez} />
      <HistoricoMensal vez={vez} />
    </>
  );
}

function comparar(atual: number, anterior: number, dias: number): string {
  const periodo = dias === 365 ? "12 meses anteriores" : `${dias} dias anteriores`;
  if (!anterior) return atual ? `Nada recebido nos ${periodo}` : "Nenhuma cobrança neste período";
  const pct = Math.round(((atual - anterior) / anterior) * 100);
  return `${pct > 0 ? "+" : ""}${pct}% em relação aos ${periodo} (${reais(anterior)})`;
}

function Resumo({ d }: { d: Monitor }) {
  const { agora, periodo, movimento, pix_lojas: pix } = d;
  const barras = d.serie.map((s) => ({ chave: s.dia, ...rotuloDoDia(s.dia, d.passo), ...s }));
  const contratos = [
    { status: "ativa", ...agora.ativas, valor: `${reais(agora.ativas.mensal)}/mês` },
    { status: "em_teste", ...agora.em_teste, valor: "ainda sem cobrança" },
    { status: "pagamento_falhou", ...agora.falhou, valor: `${reais(agora.falhou.mensal)}/mês em risco` },
    { status: "cancelando", ...agora.cancelando, valor: `${reais(agora.cancelando.mensal)}/mês de saída` },
  ];
  const total = contratos.reduce((s, c) => s + c.n, 0);

  return (
    <>
      {agora.sem_aviso ? (
        <p className="admin-aviso">
          <span><b>{numero(agora.sem_aviso)} {agora.sem_aviso === 1 ? "assinatura venceu" : "assinaturas venceram"} sem aviso da loja.</b> Confira no RevenueCat se renovou ou encerrou: até lá, não conta como ativa.</span>
          <Link href="/admin/assinaturas?status=expirada">Ver assinaturas</Link>
        </p>
      ) : null}

      <div className="admin-grade admin-grade-larga">
        <section className="admin-bloco" aria-labelledby="titulo-recebido">
          <div className="admin-destaque">
            <div>
              <h2 id="titulo-recebido">Recebido de clientes</h2>
              <strong>{reais(periodo.recebido)}</strong>
              <p>{comparar(periodo.recebido, d.anterior.recebido, d.dias)}</p>
            </div>
            <dl>
              <div><dt>Cobranças</dt><dd>{numero(periodo.pagamentos)}</dd></div>
              <div><dt>Devolvido</dt><dd>{reais(periodo.estornado)}</dd></div>
              <div><dt>Líquido estimado</dt><dd>{reais(periodo.liquido)}</dd></div>
            </dl>
          </div>
          <GraficoBarras
            barras={barras.map((b) => ({ ...b, valor: b.recebido }))}
            formato={(v) => reais(v)}
            eixo={(v) => reais(v, v % 100 === 0)}
            rotulo="Recebido"
            altura={220}
            vazio="As cobranças aparecem aqui assim que a loja confirmar a primeira venda."
          />
          <p className="admin-nota">
            Líquido estimado: já sem os reembolsos, a comissão da loja e os impostos que ela informa. Google e Apple repassam o dinheiro depois, em lotes.
            {periodo.sem_comissao ? ` Em ${numero(periodo.sem_comissao)} ${periodo.sem_comissao === 1 ? "lançamento" : "lançamentos"} a comissão não foi informada e entrou o valor cheio.` : ""}
          </p>
        </section>

        <section className="admin-bloco" aria-labelledby="titulo-ativo">
          <div className="admin-destaque" style={{ marginBottom: 0 }}>
            <div>
              <h2 id="titulo-ativo">Ativo agora, por mês</h2>
              <strong>{reais(agora.ativas.mensal)}</strong>
              <p>
                {agora.ativas.n ? `${numero(agora.ativas.n)} ${agora.ativas.n === 1 ? "assinante pagando" : "assinantes pagando"}` : "Nenhum assinante pagando ainda"}
                {agora.anuais ? `, ${numero(agora.anuais)} no plano anual (dividido por 12)` : ""}
              </p>
            </div>
          </div>
          {total ? (
            <div className="admin-faixa" aria-hidden="true">
              {contratos.filter((c) => c.n).map((c) => <i key={c.status} style={{ flex: c.n, background: SITUACOES[c.status].cor }} />)}
            </div>
          ) : null}
          <div className="admin-linhas">
            {contratos.map((c) => (
              <Link key={c.status} href={`/admin/assinaturas?status=${c.status}`}>
                <Situacao status={c.status} />
                <b>{numero(c.n)}</b>
                <small />
                <small>{c.valor}</small>
              </Link>
            ))}
          </div>
          {d.compras_de_teste ? <p className="admin-nota">{numero(d.compras_de_teste)} {d.compras_de_teste === 1 ? "compra de teste da equipe ficou" : "compras de teste da equipe ficaram"} fora destes números.</p> : null}
        </section>
      </div>

      <div className="admin-grade admin-grade-larga">
        <section className="admin-bloco">
          <div className="admin-bloco-titulo"><h2>Assinantes que entraram e saíram</h2><span>No período escolhido</span></div>
          <GraficoBarras
            barras={barras.map((b) => ({ ...b, valor: b.entraram, abaixo: b.sairam }))}
            formato={numero}
            eixo={(v) => (Number.isInteger(v) ? numero(v) : "")}
            rotulo="Entraram"
            rotuloAbaixo="Saíram"
            altura={235}
            vazio="Ainda não houve entrada nem saída de assinantes."
          />
          <div className="admin-legenda">
            <span>Ganho <b>{reais(movimento.entrou_mensal)}/mês</b></span>
            <span>Perda <b>{reais(movimento.saiu_mensal)}/mês</b></span>
            <span>Testes grátis iniciados <b>{numero(movimento.testes)}</b></span>
            <span>Testes que não viraram compra <b>{numero(movimento.testes_sem_compra)}</b></span>
          </div>
        </section>

        <section className="admin-bloco">
          <div className="admin-bloco-titulo"><h2>Próximos 7 dias</h2></div>
          <div className="admin-linhas">
            <div><span>Renovações previstas</span><b>{reais(agora.renovam_7d.valor)}</b><small>{numero(agora.renovam_7d.n)} {agora.renovam_7d.n === 1 ? "assinatura" : "assinaturas"}</small><small /></div>
            <div><span>Testes grátis que acabam</span><b>{numero(agora.testes_acabam_7d)}</b><small>Viram cobrança se ninguém cancelar</small><small /></div>
            <div><span>Saídas já agendadas</span><b>{numero(agora.saem_7d.n)}</b><small>{reais(agora.saem_7d.mensal)}/mês a menos</small><small /></div>
          </div>
          <div className="admin-bloco-titulo" style={{ margin: "22px 0 4px" }}><h2>Cobranças recusadas</h2><span>No período</span></div>
          <div className="admin-linhas">
            <div><span>Falharam</span><b>{numero(movimento.falharam)}</b></div>
            <div><span>Recuperadas depois</span><b>{numero(movimento.recuperaram)}</b></div>
          </div>
        </section>
      </div>

      {pix.pagos || pix.abertos || pix.perdidos || pix.a_devolver || pix.devolvido ? (
        <section className="admin-bloco">
          <div className="admin-bloco-titulo"><h2>Pix dos pedidos nas lojas parceiras</h2><span>Não entra na receita do PetLive</span></div>
          <div className="admin-destaque" style={{ marginBottom: 0 }}>
            <dl>
              <div><dt>Pago ({numero(pix.pagos)})</dt><dd>{reais(pix.pago)}</dd></div>
              <div><dt>Aguardando ({numero(pix.abertos)})</dt><dd>{reais(pix.aberto)}</dd></div>
              <div><dt>A devolver ({numero(pix.a_devolver)})</dt><dd>{reais(pix.devolver)}</dd></div>
              <div><dt>Devolvido</dt><dd>{reais(pix.devolvido)}</dd></div>
              <div><dt>Vencidos ou cancelados</dt><dd>{numero(pix.perdidos)}</dd></div>
            </dl>
          </div>
        </section>
      ) : null}
    </>
  );
}
