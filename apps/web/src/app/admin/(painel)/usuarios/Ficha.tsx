"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { haQuanto, numero, useAdmin } from "@/components/admin/Painel";
import { Erro, Esqueleto, Situacao } from "@/components/admin/Pecas";
import { rpcAdmin } from "@/lib/admin/supabase";
import { FotoPet, type PetResumo } from "./FotoPet";

type Dados = {
  id: string; nome: string; email: string | null; cidade: string | null; plano: string; criado_em: string;
  ultimo_uso: string | null; dias_uso_30d: number; aparelhos: string[]; suspenso: boolean; equipe: boolean; lojista: boolean;
  cortesia_ate: string | null; assinatura: { status: string; ciclo: string; provedor: string; periodo_fim: string } | null; pago_centavos: number | null;
  pets: (PetResumo & { raca: string | null; nascimento: string | null; criado_em: string; familia: number; perdido: boolean })[];
  vacinas: number; lembretes_ativos: number; remedios: number; documentos: number; lugares_salvos: number; indicacoes: number; alertas_perdido: number;
  pedidos_lgpd: { tipo: string; status: string; criado_em: string }[];
  historico: { acao: string; motivo: string | null; por: string | null; criado_em: string }[];
};

const APARELHOS: Record<string, string> = { android: "Android", ios: "iPhone", web: "Navegador" };
const LOJAS: Record<string, string> = { google_play: "Google Play", app_store: "App Store", asaas: "Asaas" };
const PEDIDOS: Record<string, string> = { exportar: "Exportar dados", apagar: "Apagar a conta", corrigir: "Corrigir dados" };
const ANDAMENTO: Record<string, string> = { novo: "novo", aguardando_confirmacao: "aguardando confirmação", em_andamento: "em andamento", concluido: "concluído", cancelado: "cancelado" };
const data = (v: string) => new Date(v).toLocaleDateString("pt-BR");
const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const VIGENTES = ["em_teste", "ativa", "pagamento_falhou", "cancelando"];

function idade(nascimento: string | null): string | null {
  if (!nascimento) return null;
  const [a, m, d] = nascimento.split("-").map(Number);
  const hoje = new Date();
  const meses = (hoje.getFullYear() - a) * 12 + hoje.getMonth() + 1 - m - (hoje.getDate() < d ? 1 : 0);
  if (meses < 0) return null;
  if (meses < 12) return meses <= 1 ? `${meses}\u00a0mês` : `${meses}\u00a0meses`;
  const anos = Math.floor(meses / 12);
  return anos === 1 ? "1\u00a0ano" : `${anos}\u00a0anos`;
}

/** Ficha do tutor em um painel lateral. Fecha com Esc, no fundo ou no botão. */
export function Ficha({ id, fechar, mudou }: { id: string; fechar: () => void; mudou: () => void }) {
  const janela = useRef<HTMLDialogElement>(null);
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [repetir, setRepetir] = useState(0);

  useEffect(() => { if (!janela.current?.open) janela.current?.showModal(); }, []);
  useEffect(() => {
    let ativo = true;
    rpcAdmin<Dados | null>("admin_usuario", { p_id: id }).then(
      (d) => { if (ativo) { setDados(d); setErro(d ? "" : "Esta conta não existe mais."); } },
      (e: Error) => { if (ativo) setErro(e.message); },
    );
    return () => { ativo = false; };
  }, [id, repetir]);

  return (
    <dialog ref={janela} className="admin-gaveta" aria-label={dados ? `Ficha de ${dados.nome}` : "Ficha do tutor"} onClose={fechar}
      onClick={(e) => { if (e.target === e.currentTarget) janela.current?.close(); }}>
      <div className="admin-gaveta-corpo">
        <button type="button" className="admin-botao admin-gaveta-fechar" onClick={() => janela.current?.close()}>Fechar</button>
        {erro ? <Erro tentar={() => setRepetir((n) => n + 1)}>{erro}</Erro> : null}
        {dados ? <Conteudo d={dados} mudou={() => { setRepetir((n) => n + 1); mudou(); }} /> : erro ? null : <Esqueleto linhas={5} />}
      </div>
    </dialog>
  );
}

function Parte({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <section className="admin-ficha-parte"><h3>{titulo}</h3>{children}</section>;
}

function Itens({ itens }: { itens: [string, ReactNode][] }) {
  return <dl className="admin-ficha-itens">{itens.map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}</dl>;
}

function Conteudo({ d, mudou }: { d: Dados; mudou: () => void }) {
  const admin = useAdmin();
  const router = useRouter();
  const [copiado, setCopiado] = useState(false);
  const assinando = Boolean(d.assinatura && VIGENTES.includes(d.assinatura.status) && new Date(d.assinatura.periodo_fim) > new Date());

  async function copiar() {
    try {
      await navigator.clipboard.writeText(d.email ?? "");
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch { /* Sem permissão para copiar: o e-mail continua na tela. */ }
  }
  // O e-mail vai pela sessão do navegador, e não pelo endereço da página.
  function darCortesia() {
    sessionStorage.setItem("petlive-cortesia-para", d.email ?? d.nome);
    router.push("/admin/cortesias");
  }

  return (
    <>
      <header className="admin-ficha-topo">
        <span className="admin-avatar" aria-hidden="true">{d.nome.charAt(0).toUpperCase()}</span>
        <div>
          <h2>{d.nome}{d.equipe ? <span className="admin-etiqueta">Equipe</span> : null}{d.lojista ? <span className="admin-etiqueta">Lojista</span> : null}</h2>
          <p>{d.email ?? "Sem e-mail"}</p>
          <p>{d.cidade ? `${d.cidade}, ` : ""}no PetLive desde {data(d.criado_em)}</p>
        </div>
      </header>
      <div className="admin-ficha-acoes">
        {d.email ? <><a className="admin-botao" href={`mailto:${d.email}`}>Enviar e-mail</a><button type="button" className="admin-botao" onClick={copiar}>{copiado ? "Copiado" : "Copiar e-mail"}</button></> : null}
        {admin.papel === "super" && !assinando && !d.cortesia_ate ? <button type="button" className="admin-botao" onClick={darCortesia}>Dar Premium</button> : null}
      </div>
      {d.suspenso ? <p className="admin-aviso">Conta suspensa: a pessoa não consegue entrar no app.</p> : null}

      <Parte titulo={d.pets.length ? `Pets (${d.pets.length})` : "Pets"}>
        {d.pets.length ? (
          <ul className="admin-ficha-pets">
            {d.pets.map((p) => (
              <li key={p.id}>
                <FotoPet pet={p} perdido={p.perdido} />
                <div>
                  <b>{p.nome}</b>
                  <small>{[p.especie === "gato" ? "Gato" : "Cão", p.raca, p.em_memoria ? null : idade(p.nascimento)].filter(Boolean).join(", ")}</small>
                  {p.perdido ? <small className="text-perigo">Perdido agora</small> : null}
                  {p.em_memoria ? <small>Em memória</small> : null}
                  {p.familia ? <small>Dividido com {p.familia} {p.familia === 1 ? "pessoa" : "pessoas"}</small> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="admin-ficha-vazio">Ainda não cadastrou nenhum pet.</p>}
      </Parte>

      <Parte titulo="Uso do app">
        <Itens itens={[
          ["Último uso", haQuanto(d.ultimo_uso)],
          ["Dias com uso no mês", `${d.dias_uso_30d} de 30`],
          ["Aparelho com avisos", d.aparelhos.map((a) => APARELHOS[a] ?? a).join(", ") || "Nenhum"],
          ["Lembretes ativos", numero(d.lembretes_ativos)],
          ["Vacinas registradas", numero(d.vacinas)],
          ["Remédios", numero(d.remedios)],
          ["Documentos", numero(d.documentos)],
          ["Lugares salvos", numero(d.lugares_salvos)],
          ["Lugares indicados", numero(d.indicacoes)],
          ["Alertas de pet perdido", numero(d.alertas_perdido)],
        ]} />
      </Parte>

      <Parte titulo="Plano">
        <Itens itens={[
          ["Plano atual", d.plano === "premium" ? "Premium" : "Grátis"],
          ...(d.cortesia_ate ? [["Cortesia até", data(d.cortesia_ate)] as [string, ReactNode]] : []),
          ...(d.assinatura ? [
            ["Assinatura", <Situacao key="s" status={d.assinatura.status} />] as [string, ReactNode],
            [assinando ? "Vale até" : "Terminou em", data(d.assinatura.periodo_fim)] as [string, ReactNode],
            ["Loja", `${LOJAS[d.assinatura.provedor] ?? d.assinatura.provedor}, ${d.assinatura.ciclo}`] as [string, ReactNode],
          ] : []),
          ...(d.pago_centavos === null ? [] : [["Já pagou", reais(d.pago_centavos)] as [string, ReactNode]]),
        ]} />
      </Parte>

      {d.pedidos_lgpd.length ? (
        <Parte titulo="Pedidos de privacidade">
          <Itens itens={d.pedidos_lgpd.map((p) => [`${PEDIDOS[p.tipo] ?? p.tipo}, ${data(p.criado_em)}`, ANDAMENTO[p.status] ?? p.status])} />
        </Parte>
      ) : null}

      <Parte titulo="O que a equipe já fez">
        {d.historico.length ? (
          <ul className="admin-ficha-historico">{d.historico.map((h, i) => <li key={i}><b>{h.por ?? "Fora da equipe"} {h.acao}</b><small>{new Date(h.criado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}{h.motivo ? `. Motivo: ${h.motivo}` : ""}</small></li>)}</ul>
        ) : <p className="admin-ficha-vazio">Nenhuma ação nesta conta.</p>}
      </Parte>

      {["super", "moderacao"].includes(admin.papel) ? <Suspender d={d} mudou={mudou} /> : null}
      <p className="admin-nota">Peso, exames e outros dados de saúde do pet não aparecem aqui, só a quantidade de registros da conta.</p>
    </>
  );
}

function Suspender({ d, mudou }: { d: Dados; mudou: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const suspender = !d.suspenso;

  async function confirmar(e: FormEvent) {
    e.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    setErro("");
    try {
      await rpcAdmin("admin_suspender", { p_id: d.id, p_suspender: suspender, p_motivo: motivo.trim() });
      setAberto(false);
      setMotivo("");
      mudou();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível concluir.");
    }
    setOcupado(false);
  }

  if (!aberto) return <button type="button" className={`admin-botao ${suspender ? "text-perigo" : ""}`} onClick={() => setAberto(true)}>{suspender ? "Suspender conta" : "Reativar conta"}</button>;
  return (
    <form className="admin-confirmar admin-formulario" onSubmit={confirmar}>
      <p>{suspender ? <><b>Suspender {d.nome}?</b> A pessoa deixa de entrar no app. Nada é apagado, e dá para reativar depois.</> : <><b>Reativar {d.nome}?</b> A pessoa volta a entrar no app.</>}{suspender && d.assinatura && VIGENTES.includes(d.assinatura.status) ? " A cobrança da assinatura na loja continua." : ""}</p>
      {suspender ? <label>Motivo<input required autoFocus minLength={3} maxLength={300} value={motivo} disabled={ocupado} onChange={(e) => setMotivo(e.target.value)} /><small>Fica no registro de ações da equipe.</small></label> : null}
      {erro ? <Erro>{erro}</Erro> : null}
      <div className="flex flex-wrap gap-2">
        <button className="admin-botao admin-botao-forte" disabled={ocupado || (suspender && motivo.trim().length < 3)}>{suspender ? "Suspender" : "Reativar"}</button>
        <button type="button" className="admin-botao" disabled={ocupado} onClick={() => { setAberto(false); setErro(""); }}>Voltar</button>
      </div>
    </form>
  );
}
