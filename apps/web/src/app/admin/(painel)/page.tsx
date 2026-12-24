"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Cabecalho, numero, useAdmin } from "@/components/admin/Painel";
import { GraficoBarras } from "@/components/admin/Graficos";
import { Erro, Esqueleto, SITUACOES, Situacao } from "@/components/admin/Pecas";
import { UsoSos } from "@/components/admin/UsoSos";
import { reais, rotuloDoDia, type Monitor } from "@/lib/admin/dinheiro";
import { rpcAdmin } from "@/lib/admin/supabase";

type Visao = {
  tutores: number;
  tutores_novos_30d: number;
  ativos_7d: number;
  ativos_30d: number;
  pets: number;
  pets_caes: number;
  pets_gatos: number;
  lembretes_concluidos_30d: number;
  doses_confirmadas_30d: number;
  doses_pela_notificacao_30d: number;
  sos_30d: number;
  sos_ligacoes_30d: number;
  com_lembrete_ativo: number;
  assinantes: number;
  perdidos: { ativos: number; encontrados_30d: number; avistamentos_7d: number };
  atencao: { indicacoes_em_analise: number; lgpd_pendentes: number; contatos_7d: number; lojistas_interessados: number; perdidos_ativos: number };
  ativos_por_semana: { semana: string; tutores: number }[];
};

const pct = (parte: number, todo: number) => (todo ? `${Math.round((parte / todo) * 100)}%` : "—");

/**
 * Visão geral (protótipo AdminVisao): números do Gate 1 (BUSINESS.md 14),
 * assinantes Premium e pets perdidos. Lojas e avaliações das lojas de apps
 * entram quando essas partes existirem.
 */
export default function VisaoGeral() {
  const [visao, setVisao] = useState<Visao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const admin = useAdmin();
  // Receita só para quem vê o financeiro (super, financeiro e leitura).
  const veFinanceiro = ["super", "financeiro", "leitura"].includes(admin.papel);
  const [dinheiro, setDinheiro] = useState<Monitor | null>(null);
  const [erroDinheiro, setErroDinheiro] = useState<string | null>(null);

  useEffect(() => {
    rpcAdmin<Visao>("admin_visao").then(setVisao, (e: Error) => setErro(e.message));
  }, []);

  useEffect(() => {
    if (veFinanceiro) rpcAdmin<Monitor>("admin_monitor", { p_dias: 30 }).then(setDinheiro, (e: Error) => setErroDinheiro(e.message));
  }, [veFinanceiro]);

  if (erro) return <><Cabecalho titulo="Visão geral" subtitulo="Resumo do PetLive" /><Erro>Não foi possível ler o resumo. {erro}</Erro></>;
  if (!visao) return <><Cabecalho titulo="Visão geral" subtitulo="Resumo do PetLive" /><div className="admin-grade admin-grade-larga"><Esqueleto linhas={4} altura={340} /><Esqueleto linhas={4} altura={340} /></div></>;

  const atencao = [
    { n: visao.atencao.lgpd_pendentes, texto: "Pedidos de privacidade em aberto", href: "/admin/lgpd", fundo: "bg-rosa-fundo text-rosa-texto", icone: "◎", papeis: ["super", "suporte", "leitura"] },
    { n: visao.atencao.indicacoes_em_analise, texto: "Indicações de lugares para analisar", href: "/admin/moderacao", fundo: "bg-amarelo-fundo text-amarelo-texto", icone: "⚑", papeis: ["super", "moderacao", "leitura"] },
    { n: visao.atencao.contatos_7d, texto: "Mensagens do site em 7 dias", href: "/admin/suporte", fundo: "bg-azul-fundo text-azul-escuro", icone: "✉", papeis: ["super", "suporte", "leitura"] },
    { n: visao.atencao.lojistas_interessados, texto: "Lojas interessadas no PetLive", href: "/admin/suporte", fundo: "bg-roxo-fundo text-roxo-texto", icone: "⌂", papeis: ["super", "suporte", "leitura"] },
    { n: visao.atencao.perdidos_ativos, texto: "Alertas de pet perdido ativos", href: "/admin/moderacao", fundo: "bg-rosa-fundo text-rosa-texto", icone: "!", papeis: ["super", "moderacao", "leitura"] },
    { n: dinheiro?.agora.falhou.n ?? 0, texto: "Assinaturas com pagamento recusado", href: "/admin/assinaturas?status=pagamento_falhou", fundo: "bg-rosa-fundo text-rosa-texto", icone: "$", papeis: ["super", "financeiro", "leitura"] },
  ].filter(a => a.n > 0 && a.papeis.includes(admin.papel));

  return <>
    <Cabecalho titulo="Visão geral" subtitulo="Os últimos 30 dias do PetLive" />
    {veFinanceiro ? <div className="mb-4">{erroDinheiro ? <Erro>Não foi possível ler os valores. {erroDinheiro}</Erro> : dinheiro ? <Dinheiro d={dinheiro} /> : <Esqueleto linhas={3} altura={260} />}</div> : null}
    <div className="admin-grade admin-grade-larga">
      <section className="admin-bloco">
        <div className="admin-destaque">
          <div><h2>Tutores ativos em 30 dias</h2><strong>{numero(visao.ativos_30d)}</strong><p>{pct(visao.ativos_30d, visao.tutores)} dos {numero(visao.tutores)} cadastrados abriram o app</p></div>
          <dl>
            <div><dt>Ativos em 7 dias</dt><dd>{numero(visao.ativos_7d)}</dd></div>
            <div><dt>Novos cadastros</dt><dd>{numero(visao.tutores_novos_30d)}</dd></div>
            <div><dt>Com lembrete ativo</dt><dd>{pct(visao.com_lembrete_ativo, visao.tutores)}</dd></div>
            {veFinanceiro ? null : <div><dt>No Premium</dt><dd>{numero(visao.assinantes)}</dd></div>}
          </dl>
        </div>
        <GraficoBarras
          barras={visao.ativos_por_semana.map(s => ({ chave: s.semana, ...rotuloDoDia(s.semana, "week"), valor: s.tutores }))}
          formato={numero}
          eixo={v => Number.isInteger(v) ? numero(v) : ""}
          rotulo="Tutores ativos"
          altura={170}
          vazio="Ainda não há atividade registrada nestas semanas."
        />
      </section>
      <section className="admin-bloco"><div className="admin-bloco-titulo"><h2>Precisa de atenção</h2><span>Agora</span></div>
        {atencao.map(a => <Link key={a.texto} href={a.href} className="admin-atencao"><span aria-hidden="true" className={a.fundo}>{a.icone}</span><b>{numero(a.n)} · {a.texto}</b><span aria-hidden="true">›</span></Link>)}
        {!atencao.length ? <p className="admin-vazio"><b>Nada pendente</b>Pedidos, denúncias e alertas aparecem aqui quando precisarem de alguém.</p> : null}
      </section>
    </div>
    <div className="mt-4 grid gap-4 md:grid-cols-3">
      <section className="admin-bloco"><h2>Pets cadastrados</h2><b className="text-2xl tracking-tight">{numero(visao.pets)}</b>
        <div className="admin-distribuicao" aria-hidden="true"><span className="bg-azul" style={{flex:visao.pets_caes || 1}}/><span className="bg-roxo-fundo" style={{flex:visao.pets_gatos || 1}}/></div>
        <div className="admin-legenda"><span>Cães <b>{pct(visao.pets_caes,visao.pets)}</b></span><span>Gatos <b>{pct(visao.pets_gatos,visao.pets)}</b></span></div>
      </section>
      <section className="admin-bloco"><h2>Cuidados em dia (30 dias)</h2><b className="text-2xl tracking-tight">{numero(visao.doses_confirmadas_30d)}</b><p className="mt-1 text-xs text-cinza">doses confirmadas</p><div className="admin-legenda"><span>Por notificação <b>{pct(visao.doses_pela_notificacao_30d,visao.doses_confirmadas_30d)}</b></span><span>Lembretes concluídos <b>{numero(visao.lembretes_concluidos_30d)}</b></span></div></section>
      <section className="admin-bloco"><h2>Segurança e acolhimento</h2><div className="grid grid-cols-2 gap-4"><div><b className="text-2xl">{numero(visao.sos_30d)}</b><p className="text-xs text-cinza">acessos ao SOS</p></div><div><b className="text-2xl">{numero(visao.perdidos.ativos)}</b><p className="text-xs text-cinza">pets perdidos</p></div></div><div className="admin-legenda"><span>Ligações <b>{numero(visao.sos_ligacoes_30d)}</b></span><span>Encontrados no mês <b>{numero(visao.perdidos.encontrados_30d)}</b></span></div></section>
    </div>
    <div className="mt-4"><UsoSos /></div>
  </>;
}

/** Resumo do dinheiro: o que entrou, o que está ativo e o que está de saída. O detalhe fica no Financeiro. */
function Dinheiro({ d }: { d: Monitor }) {
  const linhas = [
    { status: "ativa", n: d.agora.ativas.n, valor: `${reais(d.agora.ativas.mensal)}/mês` },
    { status: "em_teste", n: d.agora.em_teste.n, valor: "ainda sem cobrança" },
    { status: "pagamento_falhou", n: d.agora.falhou.n, valor: `${reais(d.agora.falhou.mensal)}/mês em risco` },
    { status: "cancelando", n: d.agora.cancelando.n, valor: `${reais(d.agora.cancelando.mensal)}/mês de saída` },
  ];
  const total = linhas.reduce((s, l) => s + l.n, 0);
  return (
    <div className="admin-grade admin-grade-larga">
      <section className="admin-bloco">
        <div className="admin-destaque">
          <div><h2>Recebido de clientes em 30 dias</h2><strong>{reais(d.periodo.recebido)}</strong><p>{d.periodo.pagamentos ? `${numero(d.periodo.pagamentos)} ${d.periodo.pagamentos === 1 ? "cobrança" : "cobranças"}, ${reais(d.periodo.liquido)} líquidos estimados` : "Nenhuma cobrança nos últimos 30 dias"}</p></div>
          <Link href="/admin/financeiro" className="admin-botao">Abrir o Financeiro</Link>
        </div>
        <GraficoBarras barras={d.serie.map(s => ({ chave: s.dia, ...rotuloDoDia(s.dia, d.passo), valor: s.recebido }))} formato={v => reais(v)} eixo={v => reais(v, v % 100 === 0)} rotulo="Recebido" altura={150} vazio="As cobranças aparecem aqui quando a loja confirmar a primeira venda." />
      </section>
      <section className="admin-bloco">
        <div className="admin-bloco-titulo" style={{ marginBottom: 0 }}><h2>Assinaturas agora</h2><span>{numero(total)} no total</span></div>
        {total ? <div className="admin-faixa" aria-hidden="true">{linhas.filter(l => l.n).map(l => <i key={l.status} style={{ flex: l.n, background: SITUACOES[l.status].cor }} />)}</div> : null}
        <div className="admin-linhas">
          {linhas.map(l => <Link key={l.status} href={`/admin/assinaturas?status=${l.status}`}><Situacao status={l.status} /><b>{numero(l.n)}</b><small /><small>{l.valor}</small></Link>)}
        </div>
      </section>
    </div>
  );
}
