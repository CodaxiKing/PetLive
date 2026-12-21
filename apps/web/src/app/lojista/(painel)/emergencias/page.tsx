"use client";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useLojaPainel } from "@/components/lojista/PainelLojista";
import { statusDaEmergencia } from "@/components/lojista/pedidos/rotulos";
import { useAgora, useCarga } from "@/components/lojista/pedidos/useCarga";
import { AreaTexto, Aviso, Botao, Cabecalho, Campo, Carregando, Entrada, ErroDeCarga, Etiqueta, Janela, Vazio } from "@/components/lojista/ui";
import { dataHora, hora, prazo } from "@/lib/lojista/formato";
import { listarEmergencias, mensagemDoErro, responderEmergencia, type Emergencia } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";

type Resposta = "vista" | "preparando" | "pronta" | "indisponivel";
/** Respostas na ordem em que acontecem: o painel só oferece o passo seguinte, nunca voltar. */
const PASSOS: { status: Exclude<Resposta, "indisponivel">; nome: string }[] = [
  { status: "vista", nome: "Vimos a ficha" },
  { status: "preparando", nome: "Equipe se preparando" },
  { status: "pronta", nome: "Sala liberada" },
];
const ATIVOS = ["enviada", "vista", "preparando"];
const RECADO_MAX = 300;

function chegada(e: Emergencia, agora: number, ativo: boolean): string {
  if (!e.eta_at) return e.eta_min ? `em cerca de ${e.eta_min} min depois do aviso` : "sem previsão";
  const falta = prazo(e.eta_at, agora);
  if (!ativo) return `às ${hora(e.eta_at)}`;
  return falta === "vencido" ? `às ${hora(e.eta_at)}, já deveria ter chegado` : `às ${hora(e.eta_at)} (${falta})`;
}

export default function Emergencias() {
  const { loja, recursos } = useLojaPainel();
  const lojaId = loja?.id ?? null;
  const ativa = !!lojaId && recursos.emergencias;
  const buscar = useMemo(() => ativa && lojaId ? () => listarEmergencias(supabaseLojista(), lojaId) : null, [ativa, lojaId]);
  const { dados, erro, carregando, atualizando, recarregar } = useCarga(buscar, 15_000);
  const agora = useAgora(15_000);
  // Recados digitados e a janela ficam aqui, fora da lista, para a recarga não apagar.
  const [recados, setRecados] = useState<Record<string, string>>({});
  const [recusa, setRecusa] = useState<{ loja: string; aviso: Emergencia; texto: string; erro: string | null } | null>(null);
  const [enviando, setEnviando] = useState<string[]>([]);
  const [falhas, setFalhas] = useState<Record<string, string>>({});

  if (!recursos.emergencias) return <Vazio titulo="Emergências são só para clínicas"
    texto="Esta tela mostra os tutores que avisaram pelo app que estão a caminho com uma emergência. Só lojas cadastradas como clínica veterinária recebem esses avisos." />;
  if (!lojaId) return <Vazio titulo="Nenhuma clínica nesta conta" texto="Cadastre a sua clínica para receber os avisos de emergência a caminho.">
    <Link href="/lojista/lojas/nova" className="rounded-full bg-tinta px-6 py-3 text-sm font-bold text-white">Cadastrar loja</Link>
  </Vazio>;

  /** Devolve a mensagem de erro, ou null quando deu certo. */
  async function responder(aviso: Emergencia, status: Resposta, mensagem: string): Promise<string | null> {
    if (enviando.includes(aviso.id)) return null;
    setEnviando(l => [...l, aviso.id]);
    setFalhas(f => { const resto = { ...f }; delete resto[aviso.id]; return resto; });
    try {
      await responderEmergencia(supabaseLojista(), aviso.id, status, mensagem.trim() || null);
      setRecados(r => { const resto = { ...r }; delete resto[aviso.id]; return resto; });
      await recarregar();
      return null;
    } catch (e) {
      const falha = mensagemDoErro(e);
      setFalhas(f => ({ ...f, [aviso.id]: falha }));
      void recarregar();
      return falha;
    } finally {
      setEnviando(l => l.filter(id => id !== aviso.id));
    }
  }

  const aberta = recusa && recusa.loja === lojaId ? recusa : null;
  const enviandoRecusa = !!aberta && enviando.includes(aberta.aviso.id);
  async function confirmarRecusa(evento: FormEvent) {
    evento.preventDefault();
    if (!aberta || enviandoRecusa) return;
    if (!aberta.texto.trim()) { setRecusa({ ...aberta, erro: "Escreva o motivo. O tutor vê no app e escolhe outra clínica." }); return; }
    const falha = await responder(aberta.aviso, "indisponivel", aberta.texto);
    setRecusa(j => j && j.aviso.id === aberta.aviso.id ? (falha ? { ...j, erro: falha } : null) : j);
  }

  return <>
    <Cabecalho sobre="Emergências" titulo="Tutores a caminho">
      <Botao variante="claro" disabled={atualizando} onClick={() => { void recarregar(); }}>{atualizando ? "Atualizando…" : "Atualizar"}</Botao>
    </Cabecalho>
    {carregando ? <Carregando texto="Carregando os avisos…" />
      : !dados ? <ErroDeCarga mensagem={erro ?? "Não foi possível carregar os avisos."} aoTentar={() => { void recarregar(); }} />
      : <div className="space-y-4">
        {erro ? <Aviso tipo="erro">Não foi possível atualizar agora. Os avisos abaixo podem estar desatualizados.</Aviso> : null}
        {dados.length === 0 ? <Vazio titulo="Nenhum aviso nas últimas 3 horas" texto="Quando um tutor avisar pelo app que está vindo com uma emergência, o aviso aparece aqui com a ficha do pet e a previsão de chegada. Esta tela confere sozinha a cada 15 segundos." /> : null}
        {dados.map(e => {
          const status = statusDaEmergencia(e.status);
          const ativo = ATIVOS.includes(e.status);
          const ocupado = enviando.includes(e.id);
          const feitos = PASSOS.findIndex(p => p.status === e.status);
          const fichaValida = !!e.ficha && new Date(e.ficha.expira_em).getTime() > agora;
          const telefone = e.telefone_tutor?.trim();
          return <article key={e.id} aria-label={`Emergência de ${e.pet?.nome ?? "pet"}`} className={`rounded-[28px] bg-white p-6 ${ativo ? "ring-2 ring-perigo/40" : ""}`}>
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">{e.pet?.nome ?? "Pet"}</h2>
                <p className="mt-1 text-sm text-cinza">Aviso enviado em {dataHora(e.criado_em)}</p>
              </div>
              <Etiqueta tipo={status.tom}>{status.nome}</Etiqueta>
            </header>
            <dl className="mt-4 space-y-1 text-sm">
              <div className="flex flex-wrap gap-x-2"><dt className="font-semibold text-cinza">Chegada prevista:</dt><dd className="font-bold">{chegada(e, agora, ativo)}</dd></div>
              {telefone ? <div className="flex flex-wrap gap-x-2"><dt className="font-semibold text-cinza">Telefone do tutor:</dt><dd><a href={`tel:${telefone.replace(/[^\d+]/g, "")}`} className="font-bold text-azul-escuro underline">{telefone}</a></dd></div> : null}
              {e.resposta ? <div className="flex flex-wrap gap-x-2"><dt className="font-semibold text-cinza">Último recado ao tutor:</dt><dd className="min-w-0 break-words">{e.resposta}</dd></div> : null}
            </dl>
            <div className="mt-4">
              {e.ficha && fichaValida ? <a href={`/ficha/${encodeURIComponent(e.ficha.codigo)}`} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full bg-azul px-6 py-3 text-sm font-bold text-tinta hover:bg-azul/80">Abrir a ficha de saúde do pet</a>
                : <p className="text-sm text-cinza">{e.ficha ? "A ficha de saúde deste aviso já venceu." : "Este aviso veio sem ficha de saúde."}</p>}
            </div>

            {ativo ? <div className="mt-5 space-y-3 border-t border-borda pt-4">
              <Campo rotulo="Recado para o tutor (opcional)" ajuda="Vai junto com a próxima resposta. Exemplo: entre pela porta lateral.">
                <Entrada value={recados[e.id] ?? ""} maxLength={RECADO_MAX} disabled={ocupado} onChange={ev => setRecados(r => ({ ...r, [e.id]: ev.target.value }))} />
              </Campo>
              {falhas[e.id] ? <Aviso tipo="erro">{falhas[e.id]}</Aviso> : null}
              <div className="flex flex-wrap items-center gap-2">
                {PASSOS.map((p, n) => n > feitos ? <Botao key={p.status} variante={n === feitos + 1 ? "principal" : "claro"} disabled={ocupado}
                  onClick={() => { void responder(e, p.status, recados[e.id] ?? ""); }}>{p.nome}</Botao> : null)}
                <Botao variante="perigo" disabled={ocupado} onClick={() => setRecusa({ loja: lojaId, aviso: e, texto: recados[e.id] ?? "", erro: null })}>Não podemos receber</Botao>
                {ocupado ? <span role="status" className="text-sm text-cinza">Enviando…</span> : null}
              </div>
            </div> : falhas[e.id] ? <div className="mt-4"><Aviso tipo="erro">{falhas[e.id]}</Aviso></div> : null}
          </article>;
        })}
      </div>}

    {aberta ? <Janela titulo={`Não podemos receber ${aberta.aviso.pet?.nome ?? "o pet"}?`} aoFechar={() => setRecusa(null)}>
      <form onSubmit={confirmarRecusa} className="space-y-5" noValidate>
        <p className="text-sm leading-relaxed text-cinza">O tutor é avisado na hora para procurar outra clínica. Depois disso este aviso não aceita outra resposta por aqui.</p>
        <Campo rotulo="Motivo" ajuda="O tutor vê este texto no app. Exemplo: sem veterinário de plantão agora.">
          <AreaTexto autoFocus value={aberta.texto} maxLength={RECADO_MAX} disabled={enviandoRecusa} onChange={ev => setRecusa(j => j ? { ...j, texto: ev.target.value, erro: null } : j)} />
        </Campo>
        {aberta.erro ? <Aviso tipo="erro">{aberta.erro}</Aviso> : null}
        <div className="flex flex-wrap gap-2">
          <Botao type="submit" variante="perigo" disabled={enviandoRecusa}>{enviandoRecusa ? "Enviando…" : "Avisar que não podemos receber"}</Botao>
          <Botao variante="claro" onClick={() => setRecusa(null)}>Voltar</Botao>
        </div>
      </form>
    </Janela> : null}
  </>;
}
