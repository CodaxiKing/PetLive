"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useLojaPainel } from "@/components/lojista/PainelLojista";
import { detalhesDoServico, PERIODO, quemPediu, statusDaSolicitacao } from "@/components/lojista/pedidos/rotulos";
import { useAgora, useCarga } from "@/components/lojista/pedidos/useCarga";
import { Aviso, Botao, Cabecalho, Carregando, ErroDeCarga, Etiqueta, Vazio } from "@/components/lojista/ui";
import { diaCurto, diaLocal, hora, somarDias } from "@/lib/lojista/formato";
import { carregarAgenda, type Folga, type Solicitacao } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";

const DIAS = 7;
type Marcacao = { ordem: string; horario: string; r: Solicitacao };

/** Como a reserva aparece num dia (AAAA-MM-DD no fuso da loja), ou null se não toca esse dia. */
function marcacaoNoDia(r: Solicitacao, dia: string): Marcacao | null {
  if (!r.starts_at) return null;
  const modelo = r.servico?.modelo;
  // Creche: só os dias escolhidos, que podem ser salteados.
  if (modelo === "dia" && r.dias.length) {
    if (!r.dias.includes(dia)) return null;
    const periodo = detalhesDoServico(r.extras).periodo;
    return { ordem: "00:00", horario: periodo ? PERIODO[periodo] : "Creche", r };
  }
  // Horário ou passeio que vira a meia-noite fica só no dia em que começa; vários dias é só hospedagem.
  const inicio = diaLocal(r.starts_at), fim = modelo === "diarias" ? diaLocal(r.ends_at ?? r.starts_at) : inicio;
  if (dia < inicio || dia > fim) return null;
  if (inicio === fim) return { ordem: hora(r.starts_at), horario: r.ends_at ? `${hora(r.starts_at)} às ${hora(r.ends_at)}` : hora(r.starts_at), r };
  // Vários dias (hospedagem): entrada, dias no meio e saída.
  if (dia === inicio) return { ordem: hora(r.starts_at), horario: `Entrada às ${hora(r.starts_at)}`, r };
  if (dia === fim && r.ends_at) return { ordem: hora(r.ends_at), horario: `Saída às ${hora(r.ends_at)}`, r };
  return { ordem: "00:00", horario: modelo === "diarias" ? "Hospedado o dia todo" : "O dia todo", r };
}

/** Texto da folga num dia, ou null se ela não toca esse dia. */
function folgaNoDia(f: Folga, dia: string): string | null {
  const inicio = diaLocal(f.starts_at), fim = diaLocal(new Date(new Date(f.ends_at).getTime() - 1));
  if (dia < inicio || dia > fim) return null;
  const quando = inicio === dia && fim === dia ? `das ${hora(f.starts_at)} às ${hora(f.ends_at)}`
    : inicio === dia ? `a partir das ${hora(f.starts_at)}` : fim === dia ? `até as ${hora(f.ends_at)}` : "o dia todo";
  return `Loja fechada ${quando}${f.reason ? `: ${f.reason}` : ""}`;
}

export default function Agenda() {
  const { loja, recursos } = useLojaPainel();
  const lojaId = loja?.id ?? null;
  const agora = useAgora(60_000);
  const hoje = diaLocal(new Date(agora));
  // null = a semana que começa hoje (acompanha a virada do dia).
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const de = escolhido ?? hoje;
  const ativa = !!lojaId && recursos.agenda;
  const buscar = useMemo(() => ativa && lojaId ? () => carregarAgenda(supabaseLojista(), lojaId, de, DIAS) : null, [ativa, lojaId, de]);
  const { dados, erro, carregando, atualizando, recarregar } = useCarga(buscar, 60_000);

  const semana = useMemo(() => Array.from({ length: DIAS }, (_, n) => {
    const dia = somarDias(de, n);
    return {
      dia,
      marcacoes: (dados?.reservas ?? []).flatMap(r => marcacaoNoDia(r, dia) ?? []).sort((a, b) => a.ordem.localeCompare(b.ordem) || a.r.numero - b.r.numero),
      folgas: (dados?.folgas ?? []).flatMap(f => { const texto = folgaNoDia(f, dia); return texto ? [{ id: f.id, texto }] : []; }),
    };
  }), [dados, de]);

  if (!lojaId) return <Vazio titulo="Nenhuma loja nesta conta" texto="Cadastre a sua loja para receber reservas dos tutores.">
    <Link href="/lojista/lojas/nova" className="rounded-full bg-tinta px-6 py-3 text-sm font-bold text-white">Cadastrar loja</Link>
  </Vazio>;
  if (!recursos.agenda) return <Vazio titulo="Esta loja não tem agenda" texto="A loja está cadastrada sem serviços, só com produtos. Para oferecer banho, consulta, creche, hospedagem ou passeio e receber reservas, mude o que a loja oferece nas configurações.">
    <Link href="/lojista/configuracoes" className="rounded-full bg-tinta px-6 py-3 text-sm font-bold text-white">Abrir configurações da loja</Link>
  </Vazio>;

  const semReservas = !!dados && semana.every(d => d.marcacoes.length === 0);
  return <>
    <Cabecalho sobre="Agenda" titulo={`${diaCurto(de)} a ${diaCurto(somarDias(de, DIAS - 1))}`}>
      <Botao variante="claro" onClick={() => setEscolhido(somarDias(de, -DIAS))}>Semana anterior</Botao>
      <Botao variante="claro" disabled={de === hoje} onClick={() => setEscolhido(null)}>Hoje</Botao>
      <Botao variante="claro" onClick={() => setEscolhido(somarDias(de, DIAS))}>Próxima semana</Botao>
      <Botao variante="claro" disabled={atualizando} onClick={() => { void recarregar(); }}>{atualizando ? "Atualizando…" : "Atualizar"}</Botao>
    </Cabecalho>
    {carregando ? <Carregando texto="Carregando a agenda…" />
      : !dados ? <ErroDeCarga mensagem={erro ?? "Não foi possível carregar a agenda."} aoTentar={() => { void recarregar(); }} />
      : <div className="space-y-3">
        {erro ? <Aviso tipo="alerta">Não foi possível atualizar agora. A agenda abaixo pode estar desatualizada.</Aviso> : null}
        {semReservas ? <Aviso>Nenhuma reserva nestes 7 dias.</Aviso> : null}
        {semana.map(d => <section key={d.dia} aria-label={diaCurto(d.dia)} className={`rounded-[28px] bg-white p-5 md:grid md:grid-cols-[150px_1fr] md:gap-5 ${d.dia === hoje ? "ring-2 ring-azul-escuro" : ""}`}>
          <div className="mb-3 md:mb-0">
            <h2 className="text-lg font-bold capitalize">{diaCurto(d.dia)}</h2>
            <p className="text-xs font-semibold text-cinza">{d.dia === hoje ? "Hoje · " : ""}{d.marcacoes.length === 0 ? "Sem reservas" : d.marcacoes.length === 1 ? "1 reserva" : `${d.marcacoes.length} reservas`}</p>
          </div>
          <div className="min-w-0 space-y-2">
            {d.folgas.map(f => <p key={f.id} className="rounded-2xl bg-amarelo-fundo px-4 py-2.5 text-sm font-medium text-amarelo-texto">{f.texto}</p>)}
            {d.marcacoes.length ? <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {d.marcacoes.map(m => {
                const status = statusDaSolicitacao(m.r.status, m.r);
                const quem = quemPediu(m.r);
                return <li key={m.r.id} className="rounded-2xl bg-suave px-4 py-3 text-sm">
                  <p className="font-bold">{m.horario}</p>
                  <p className="mt-1 break-words">{m.r.servico?.name ?? "Serviço"}</p>
                  {quem ? <p className="break-words text-cinza">{quem}</p> : null}
                  <p className="mt-2 flex flex-wrap items-center gap-2">
                    <Etiqueta tipo={status.tom}>{status.nome}</Etiqueta>
                    {m.r.status === "enviada" ? <Link href="/lojista/solicitacoes" className="text-xs font-bold text-azul-escuro underline">Responder</Link> : null}
                    <span className="text-xs text-cinza">nº {m.r.numero}</span>
                  </p>
                </li>;
              })}
            </ul> : d.folgas.length ? null : <p className="py-1 text-sm text-cinza">Dia livre.</p>}
          </div>
        </section>)}
      </div>}
  </>;
}
