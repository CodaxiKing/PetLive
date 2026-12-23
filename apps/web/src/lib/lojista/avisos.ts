// O que está esperando resposta nas lojas da conta: a contagem do menu e o que
// chegou desde a última conferida. Sem imports de tela, para testar no Node.
export type Pendente = { id: string; tipo: "pedido" | "emergencia"; titulo: string; texto: string; href: string; loja: string };

type PedidoAberto = { id: string; numero: number; itens: { nome: string; qty: number }[]; servico: { name: string } | null; tutor: string | null };
type EmergenciaAberta = { id: string; status: string; eta_min: number | null; pet: { nome: string } | null };
export type LojaConsultada = { id: string; nome: string; pedidos: PedidoAberto[]; emergencias: EmergenciaAberta[] };

/** Emergências primeiro: são as que não podem esperar. */
export function pendentesDasLojas(lojas: LojaConsultada[], variasLojas: boolean): Pendente[] {
  const onde = (nome: string) => variasLojas ? ` · ${nome}` : "";
  const emergencias = lojas.flatMap(l => l.emergencias.filter(e => e.status === "enviada").map((e): Pendente => ({
    id: e.id, tipo: "emergencia", loja: l.id, href: "/lojista/emergencias", titulo: "Emergência a caminho",
    texto: `${e.pet?.nome ?? "Um pet"}${e.eta_min ? ` chega em cerca de ${e.eta_min} min` : " está a caminho"}${onde(l.nome)}`,
  })));
  const pedidos = lojas.flatMap(l => l.pedidos.map((p): Pendente => {
    const que = p.servico?.name ?? p.itens.map(i => i.qty > 1 ? `${i.qty}× ${i.nome}` : i.nome).join(", ");
    return { id: p.id, tipo: "pedido", loja: l.id, href: "/lojista/solicitacoes", titulo: `Pedido novo nº ${p.numero}`, texto: `${[p.tutor, que].filter(Boolean).join(": ") || "Abra para ver"}${onde(l.nome)}` };
  }));
  return [...emergencias, ...pedidos];
}

/**
 * O que não estava na conferida anterior. Na primeira (null), pedido parado não
 * é novidade, mas emergência que ninguém viu aparece logo.
 */
export function novidades(antes: ReadonlySet<string> | null, agora: Pendente[]): Pendente[] {
  return antes === null ? agora.filter(p => p.tipo === "emergencia") : agora.filter(p => !antes.has(p.id));
}

/** "(2) Painel da loja" na aba do navegador; tira a contagem anterior antes de pôr a nova. */
export function tituloDaAba(atual: string, quantos: number): string {
  const limpo = atual.replace(/^\(\d+\+?\) /, "");
  return quantos > 0 ? `(${quantos > 99 ? "99+" : quantos}) ${limpo}` : limpo;
}
