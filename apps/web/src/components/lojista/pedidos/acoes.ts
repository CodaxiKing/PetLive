// O que a loja pode fazer com uma solicitação em cada situação. Segue a máquina
// de estados do servidor (solicitacao_mudar): quem recusa ou marca "não
// compareceu" informa o motivo; concluir uma entrega pede o código do tutor.
import type { Solicitacao, StatusSolicitacao } from "@/lib/lojista/painel";

export type Acao = {
  para: StatusSolicitacao; nome: string; variante: "principal" | "claro" | "perigo";
  /** O que a janela pede antes de enviar. "nada" envia direto, sem janela. */
  pede: "nada" | "confirmacao" | "motivo" | "motivo_opcional" | "codigo";
  titulo: string; explicacao: string;
  /** Texto do botão que confirma na janela. */
  confirmar: string;
  /** Completa "Solicitação nº 12: ..." depois que deu certo. */
  feito: string;
};

export const MOTIVO_MIN = 3;
export const MOTIVO_MAX = 300;

export function acoesDaSolicitacao(s: Solicitacao): Acao[] {
  const produto = s.kind === "produto";
  const entrega = s.fulfillment === "entrega";
  const estorno = s.pago ? " O valor pago por Pix volta para o tutor." : "";
  const estoque = produto ? " Os produtos voltam para o estoque." : "";
  const cancelar: Acao = {
    para: "cancelada", nome: "Cancelar", variante: "perigo", pede: "motivo_opcional",
    titulo: `Cancelar a solicitação nº ${s.numero}?`,
    explicacao: `O tutor é avisado e a solicitação é encerrada. Não dá para desfazer.${estoque}${estorno}`,
    confirmar: "Cancelar a solicitação", feito: "cancelada.",
  };
  const naoVeio = (nome: string): Acao => ({
    para: "nao_compareceu", nome, variante: "perigo", pede: "motivo",
    titulo: `${nome}: solicitação nº ${s.numero}`,
    explicacao: `A solicitação é encerrada e o tutor recebe um aviso com o motivo. Não dá para desfazer.${estoque}${s.pago ? " O valor pago por Pix não é devolvido de forma automática." : ""}`,
    confirmar: `Marcar como "${nome.toLowerCase()}"`, feito: `marcada como "${nome.toLowerCase()}".`,
  });
  const direta = (para: StatusSolicitacao, nome: string, feito: string): Acao =>
    ({ para, nome, variante: "principal", pede: "nada", titulo: nome, explicacao: "", confirmar: nome, feito });

  switch (s.status) {
    case "enviada":
      return [
        direta("confirmada", "Confirmar", "confirmada. Ela está na aba Em atendimento."),
        { para: "recusada", nome: "Recusar", variante: "perigo", pede: "motivo",
          titulo: `Recusar a solicitação nº ${s.numero}?`,
          explicacao: `O tutor recebe um aviso com o motivo. Não dá para desfazer.${estorno}`,
          confirmar: "Recusar a solicitação", feito: "recusada." },
      ];
    case "confirmada": {
      const passeio = s.servico?.modelo === "passeio";
      const avancar: Acao = produto
        ? direta("pronta", "Pedido pronto", entrega ? "pronta para sair para entrega." : "pronta. O tutor foi avisado para retirar.")
        : passeio
          // O passeio ao vivo (mapa para o tutor) só liga quando o passeador inicia pelo app dele.
          ? { para: "em_andamento", nome: "Iniciar atendimento", variante: "principal", pede: "confirmacao",
              titulo: `Iniciar o passeio nº ${s.numero} por aqui?`,
              explicacao: "O acompanhamento ao vivo no mapa só funciona quando o passeador inicia o passeio pelo app. Iniciando por aqui, o tutor é avisado de que o atendimento começou, mas não vê o trajeto.",
              confirmar: "Iniciar mesmo assim", feito: "em atendimento." }
          : direta("em_andamento", "Iniciar atendimento", "em atendimento.");
      return [avancar, naoVeio("Não compareceu"), cancelar];
    }
    case "pronta":
      return entrega
        ? [direta("em_entrega", "Saiu para entrega", "saiu para entrega. O tutor recebeu o código de 4 dígitos."), cancelar]
        : [direta("concluida", "Entregue ao tutor", "concluída."), naoVeio("Não retirou"), cancelar];
    case "em_entrega":
      return [{ para: "concluida", nome: "Concluir entrega", variante: "principal", pede: "codigo",
        titulo: `Concluir a entrega nº ${s.numero}`,
        explicacao: "Peça ao tutor o código de 4 dígitos que ele recebeu no app quando o pedido saiu para entrega.",
        confirmar: "Concluir entrega", feito: "entregue e concluída." }];
    case "em_andamento":
      return [direta("concluida", "Concluir", "concluída.")];
    default:
      return [];
  }
}
