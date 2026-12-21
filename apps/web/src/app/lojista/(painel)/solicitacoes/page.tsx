"use client";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useLojaPainel } from "@/components/lojista/PainelLojista";
import { MOTIVO_MAX, MOTIVO_MIN, type Acao } from "@/components/lojista/pedidos/acoes";
import { CartaoSolicitacao } from "@/components/lojista/pedidos/CartaoSolicitacao";
import { useAgora, useCarga } from "@/components/lojista/pedidos/useCarga";
import { Abas, AreaTexto, Aviso, Botao, Cabecalho, Campo, Carregando, Entrada, ErroDeCarga, Janela, Vazio } from "@/components/lojista/ui";
import { listarSolicitacoes, mensagemDoErro, mudarSolicitacao, type FiltroSolicitacoes, type Solicitacao } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";

const ABAS: { valor: FiltroSolicitacoes; nome: string }[] = [
  { valor: "aguardando", nome: "Aguardando resposta" },
  { valor: "abertas", nome: "Em atendimento" },
  { valor: "encerradas", nome: "Encerradas" },
];
const SEM_NADA: Record<FiltroSolicitacoes, { titulo: string; texto: string }> = {
  aguardando: { titulo: "Nenhuma solicitação esperando resposta", texto: "Quando um tutor fizer um pedido ou uma reserva, ele aparece aqui com o prazo para você responder." },
  abertas: { titulo: "Nada em atendimento agora", texto: "As solicitações que você confirmar ficam aqui até serem concluídas." },
  encerradas: { titulo: "Nenhuma solicitação encerrada", texto: "Aqui ficam as últimas solicitações concluídas, recusadas, canceladas e vencidas." },
};

/** A janela guarda o pedido e o texto digitado; a recarga da lista não mexe nela. */
type JanelaAberta = { loja: string; pedido: Solicitacao; acao: Acao; texto: string; erro: string | null };

export default function Solicitacoes() {
  const { loja } = useLojaPainel();
  const lojaId = loja?.id ?? null;
  const [aba, setAba] = useState<FiltroSolicitacoes>("aguardando");
  const buscar = useMemo(() => lojaId ? () => listarSolicitacoes(supabaseLojista(), lojaId, aba) : null, [lojaId, aba]);
  const { dados, erro, carregando, atualizando, recarregar } = useCarga(buscar, 30_000);
  const agora = useAgora();
  const [janela, setJanela] = useState<JanelaAberta | null>(null);
  const [enviando, setEnviando] = useState<string[]>([]);
  const [falhas, setFalhas] = useState<Record<string, string>>({});
  const [feito, setFeito] = useState<string | null>(null);

  if (!lojaId) return <Vazio titulo="Nenhuma loja nesta conta" texto="Cadastre a sua loja para receber pedidos e reservas dos tutores.">
    <Link href="/lojista/lojas/nova" className="rounded-full bg-tinta px-6 py-3 text-sm font-bold text-white">Cadastrar loja</Link>
  </Vazio>;

  /** Envia a mudança. Devolve a mensagem de erro, ou null quando deu certo. */
  async function mudar(pedido: Solicitacao, acao: Acao, texto: string): Promise<string | null> {
    if (enviando.includes(pedido.id)) return null;
    setEnviando(l => [...l, pedido.id]);
    setFalhas(f => { const resto = { ...f }; delete resto[pedido.id]; return resto; });
    setFeito(null);
    try {
      const limpo = texto.trim();
      await mudarSolicitacao(supabaseLojista(), pedido.id, acao.para,
        acao.pede === "motivo" || acao.pede === "motivo_opcional" ? limpo || null : null, acao.pede === "codigo" ? limpo : null);
      setFeito(`Solicitação nº ${pedido.numero}: ${acao.feito}`);
      // Os botões seguem parados até a lista voltar com a situação nova.
      await recarregar();
      return null;
    } catch (e) {
      const falha = mensagemDoErro(e);
      // Fica também no cartão, para o caso de a janela já ter sido fechada.
      setFalhas(f => ({ ...f, [pedido.id]: falha }));
      // A situação pode ter mudado por outro caminho (tutor cancelou, prazo venceu): confere a lista.
      void recarregar();
      return falha;
    } finally {
      setEnviando(l => l.filter(id => id !== pedido.id));
    }
  }

  async function agir(pedido: Solicitacao, acao: Acao) {
    if (acao.pede !== "nada") { setJanela({ loja: lojaId!, pedido, acao, texto: "", erro: null }); return; }
    await mudar(pedido, acao, "");
  }

  const aberta = janela && janela.loja === lojaId ? janela : null;
  const enviandoJanela = !!aberta && enviando.includes(aberta.pedido.id);
  function validar(j: JanelaAberta): string | null {
    const texto = j.texto.trim();
    if (j.acao.pede === "motivo" && texto.length < MOTIVO_MIN) return "Escreva o motivo. O tutor vê no app.";
    if (j.acao.pede === "codigo" && !/^\d{4}$/.test(texto)) return "Digite os 4 números do código.";
    return null;
  }
  async function confirmarJanela(evento: FormEvent) {
    evento.preventDefault();
    if (!aberta || enviandoJanela) return;
    const invalido = validar(aberta);
    if (invalido) { setJanela({ ...aberta, erro: invalido }); return; }
    setJanela({ ...aberta, erro: null });
    const falha = await mudar(aberta.pedido, aberta.acao, aberta.texto);
    // Só mexe na janela se ela ainda for a mesma (o lojista pode ter fechado e aberto outra).
    setJanela(j => j && j.pedido.id === aberta.pedido.id && j.acao.para === aberta.acao.para ? (falha ? { ...j, erro: falha } : null) : j);
  }
  const digitar = (texto: string) => setJanela(j => j ? { ...j, texto, erro: null } : j);

  const vazio = SEM_NADA[aba];
  return <>
    <Cabecalho sobre="Solicitações" titulo="Pedidos e reservas da loja">
      <Botao variante="claro" disabled={atualizando} onClick={() => { void recarregar(); }}>{atualizando ? "Atualizando…" : "Atualizar"}</Botao>
    </Cabecalho>
    <Abas rotulo="Situação das solicitações" opcoes={ABAS} valor={aba} aoMudar={v => { setAba(v); setFeito(null); }} />
    <div className="space-y-4">
      {feito ? <Aviso tipo="ok">{feito}</Aviso> : null}
      {carregando ? <Carregando texto="Carregando solicitações…" />
        : !dados ? <ErroDeCarga mensagem={erro ?? "Não foi possível carregar as solicitações."} aoTentar={() => { void recarregar(); }} />
        : <>
          {erro ? <Aviso tipo="alerta">Não foi possível atualizar agora. A lista abaixo pode estar desatualizada.</Aviso> : null}
          {dados.length === 0 ? <Vazio titulo={vazio.titulo} texto={vazio.texto} /> : null}
          {dados.map(s => <CartaoSolicitacao key={s.id} s={s} agora={agora} ocupado={enviando.includes(s.id)} erro={falhas[s.id] ?? null} aoAgir={acao => { void agir(s, acao); }} />)}
          {dados.length >= 100 ? <p className="px-2 text-sm text-cinza">Mostrando as 100 mais recentes.</p> : null}
        </>}
    </div>

    {aberta ? <Janela titulo={aberta.acao.titulo} aoFechar={() => setJanela(null)}>
      <form onSubmit={confirmarJanela} className="space-y-5" noValidate>
        <p className="text-sm leading-relaxed text-cinza">{aberta.acao.explicacao}</p>
        {aberta.acao.pede === "motivo" || aberta.acao.pede === "motivo_opcional" ? <Campo
          rotulo={aberta.acao.pede === "motivo" ? "Motivo" : "Motivo (opcional)"} ajuda="O tutor vê este texto no app.">
          <AreaTexto autoFocus value={aberta.texto} maxLength={MOTIVO_MAX} disabled={enviandoJanela} onChange={e => digitar(e.target.value)}
            placeholder={aberta.acao.para === "recusada" ? "Exemplo: sem horário livre neste dia" : undefined} />
        </Campo> : null}
        {aberta.acao.pede === "codigo" ? <Campo rotulo="Código de entrega" ajuda="São 4 números.">
          <Entrada autoFocus value={aberta.texto} inputMode="numeric" autoComplete="off" maxLength={4} disabled={enviandoJanela} className="max-w-40 text-center text-2xl font-bold tracking-[0.4em]"
            onChange={e => digitar(e.target.value.replace(/\D/g, "").slice(0, 4))} />
        </Campo> : null}
        {aberta.erro ? <Aviso tipo="erro">{aberta.erro}</Aviso> : null}
        <div className="flex flex-wrap gap-2">
          <Botao type="submit" variante={aberta.acao.variante === "perigo" ? "perigo" : "principal"} disabled={enviandoJanela}>{enviandoJanela ? "Enviando…" : aberta.acao.confirmar}</Botao>
          <Botao variante="claro" autoFocus={aberta.acao.pede === "confirmacao"} onClick={() => setJanela(null)}>Voltar</Botao>
        </div>
      </form>
    </Janela> : null}
  </>;
}
