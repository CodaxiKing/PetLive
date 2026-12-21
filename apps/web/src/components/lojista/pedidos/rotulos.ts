// Nomes que o lojista lê para cada situação de solicitação e de emergência,
// e a leitura dos detalhes de serviço (creche, hospedagem, passeio).
import { dataHora, diaCurto, hora } from "@/lib/lojista/formato";
import type { Emergencia, Solicitacao } from "@/lib/lojista/painel";

export type Tom = "info" | "ok" | "alerta" | "erro" | "neutro";
type Rotulo = { nome: string; tom: Tom };

const STATUS: Record<string, Rotulo> = {
  aguardando_pagamento: { nome: "Aguardando o Pix do tutor", tom: "neutro" },
  enviada: { nome: "Aguardando resposta", tom: "alerta" },
  confirmada: { nome: "Confirmada", tom: "info" },
  pronta: { nome: "Pronto", tom: "info" },
  em_entrega: { nome: "Saiu para entrega", tom: "info" },
  em_andamento: { nome: "Em atendimento", tom: "info" },
  concluida: { nome: "Concluída", tom: "ok" },
  recusada: { nome: "Recusada pela loja", tom: "erro" },
  cancelada: { nome: "Cancelada", tom: "neutro" },
  expirada: { nome: "Venceu sem resposta", tom: "erro" },
  nao_compareceu: { nome: "Não compareceu", tom: "erro" },
};

type Contexto = Pick<Solicitacao, "kind" | "fulfillment">;
/** Situação em português. Com o pedido em mãos, "pronta" e "não compareceu" dizem se é retirada ou entrega. */
export function statusDaSolicitacao(status: string, s?: Contexto): Rotulo {
  if (s?.kind === "produto") {
    if (status === "pronta") return { nome: s.fulfillment === "entrega" ? "Pronto para sair para entrega" : "Pronto para retirada", tom: "info" };
    if (status === "nao_compareceu") return { nome: "Não retirado", tom: "erro" };
  }
  return STATUS[status] ?? { nome: status, tom: "neutro" };
}

export const ESPECIE = { cao: "cão", gato: "gato" } as const;
/** "Ana · Rex (cão)", com o que houver. */
export function quemPediu(s: Pick<Solicitacao, "tutor" | "pet">): string | null {
  const pet = s.pet ? `${s.pet.nome} (${ESPECIE[s.pet.especie] ?? "pet"})` : null;
  return [pet, s.tutor ? `tutor ${s.tutor}` : null].filter(Boolean).join(" · ") || null;
}

export type ExtraReserva = { nome: string; price_cents: number; por_dia: boolean };
export type DetalhesServico = { periodo: "dia" | "meio" | null; pacote: boolean; porte: string | null; noites: number | null; duracao: number | null; extras: ExtraReserva[] };
function registro(v: unknown): v is Record<string, unknown> { return !!v && typeof v === "object" && !Array.isArray(v); }
/** `extras` vem do banco sem tipo fixo: cada modelo de serviço guarda coisas diferentes. */
export function detalhesDoServico(extras: unknown): DetalhesServico {
  const e = registro(extras) ? extras : {};
  const lista = Array.isArray(e.extras) ? e.extras : [];
  return {
    periodo: e.periodo === "dia" || e.periodo === "meio" ? e.periodo : null,
    pacote: e.pacote === true,
    porte: typeof e.porte === "string" ? e.porte : null,
    noites: typeof e.noites === "number" ? e.noites : null,
    duracao: typeof e.duracao === "number" ? e.duracao : null,
    extras: lista.filter(registro).flatMap(x => typeof x.nome === "string" && typeof x.price_cents === "number"
      ? [{ nome: x.nome, price_cents: x.price_cents, por_dia: x.por_dia === true }] : []),
  };
}
export const PERIODO = { dia: "Dia inteiro", meio: "Meio período" } as const;
export const PORTE: Record<string, string> = { pequeno: "pequeno", medio: "médio", grande: "grande" };

/** Linhas de "quando" de um serviço: dias da creche, entrada e saída da hospedagem ou data e horário. */
export function quandoDoServico(s: Pick<Solicitacao, "servico" | "starts_at" | "ends_at" | "dias" | "extras">): { rotulo: string; valor: string }[] {
  const modelo = s.servico?.modelo;
  const d = detalhesDoServico(s.extras);
  if (modelo === "dia" && s.dias.length) {
    return [{ rotulo: s.dias.length === 1 ? "Dia" : `Dias (${s.dias.length})`, valor: s.dias.map(diaCurto).join("; ") },
      ...(d.periodo ? [{ rotulo: "Período", valor: `${PERIODO[d.periodo]}${d.pacote ? ", pacote" : ""}` }] : [])];
  }
  if (modelo === "diarias") {
    return [{ rotulo: "Entrada", valor: dataHora(s.starts_at) }, { rotulo: "Saída", valor: dataHora(s.ends_at) },
      ...(d.noites ? [{ rotulo: "Noites", valor: `${d.noites}${d.porte ? `, pet de porte ${PORTE[d.porte] ?? d.porte}` : ""}` }] : [])];
  }
  if (!s.starts_at) return [];
  return [{ rotulo: "Quando", valor: s.ends_at ? `${dataHora(s.starts_at)} até ${hora(s.ends_at)}` : dataHora(s.starts_at) }];
}

const STATUS_EMERGENCIA: Record<string, Rotulo> = {
  enviada: { nome: "Aguardando a clínica", tom: "alerta" },
  vista: { nome: "Ficha vista", tom: "info" },
  preparando: { nome: "Equipe se preparando", tom: "info" },
  pronta: { nome: "Sala liberada", tom: "ok" },
  indisponivel: { nome: "Sem vaga, tutor avisado", tom: "erro" },
  chegou: { nome: "Chegou na clínica", tom: "ok" },
  cancelada: { nome: "Cancelado pelo tutor", tom: "neutro" },
  expirada: { nome: "Aviso vencido", tom: "neutro" },
  substituida: { nome: "Tutor mudou de clínica", tom: "neutro" },
};
export function statusDaEmergencia(status: Emergencia["status"]): Rotulo {
  return STATUS_EMERGENCIA[status] ?? { nome: status, tom: "neutro" };
}
