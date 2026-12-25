import type { Metadata } from "next";
import { PaginaLegal, type SecaoLegal } from "@/components/PaginaLegal";

export const metadata: Metadata = {
  title: "Excluir conta",
  description: "Como excluir a sua conta do PetLive, pelo app ou por e-mail, e o que acontece com os seus dados.",
  alternates: { canonical: "/excluir-conta" },
};

const ASSUNTO = encodeURIComponent("Excluir minha conta do PetLive");
const CORPO = encodeURIComponent(
  "Quero excluir a minha conta do PetLive e os dados ligados a ela.\n\nE-mail da conta: ",
);

/** Endereço informado ao Google Play em Segurança dos dados: precisa funcionar sem o app e sem login. */
const SECOES: SecaoLegal[] = [
  {
    titulo: "Pelo app",
    itens: [
      "Abra o PetLive e entre na sua conta.",
      "Toque em Perfil e depois em Privacidade e dados.",
      "Toque em Excluir minha conta e confirme.",
    ],
  },
  {
    titulo: "Sem o app",
    paragrafos: [
      "Envie um e-mail para dpo@petlive.app com o assunto Excluir minha conta do PetLive. Use o mesmo e-mail da conta, para confirmarmos que o pedido é seu. Não envie a sua senha.",
      "Se não conseguir acessar esse e-mail, escreva de outro endereço e informe qual é a conta. Vamos responder com os próximos passos.",
    ],
    link: { texto: "Pedir a exclusão por e-mail", href: `mailto:dpo@petlive.app?subject=${ASSUNTO}&body=${CORPO}` },
  },
  {
    titulo: "Quando os dados são apagados",
    paragrafos: [
      "A conta e os dados são apagados 30 dias depois do pedido. Até lá você pode mudar de ideia e cancelar, no app ou respondendo ao e-mail. Depois desse prazo, não é possível recuperar nada.",
    ],
  },
  {
    titulo: "O que é apagado",
    itens: [
      "Seu cadastro: nome, e-mail, telefone, cidade, endereços e contato de emergência.",
      "Seus pets e todo o histórico: vacinas, remédios, consultas, peso, lembretes, documentos e despesas.",
      "Fotos e arquivos enviados.",
      "Passeios sincronizados e regiões salvas para avisos.",
      "Posts, comentários, avaliações, mensagens, pedidos e alertas de pet perdido.",
    ],
  },
  {
    titulo: "O que é mantido",
    itens: [
      "Registros financeiros de assinaturas, como valor e data, sem ligação com a sua conta no PetLive.",
      "O comprovante de que a exclusão foi pedida e concluída.",
      "Registros que lojas, Google Play, App Store e provedores de pagamento precisam manter por lei. Eles ficam com essas empresas.",
    ],
  },
  {
    titulo: "Se você assina o Premium",
    paragrafos: [
      "Cancele a assinatura antes de excluir a conta. Excluir a conta ou desinstalar o app não cancela a cobrança.",
      "No Android, abra o Google Play, toque na sua foto e vá em Pagamentos e assinaturas › Assinaturas. No iPhone, abra Ajustes, toque no seu nome e vá em Assinaturas.",
    ],
  },
  {
    titulo: "Apagar só uma parte dos dados",
    paragrafos: [
      "Você não precisa excluir a conta para isso. No app, dá para excluir um pet, apagar registros e apagar os passeios do aparelho e da nuvem. Se preferir, peça por e-mail e diga o que quer apagar.",
    ],
  },
];

export default function PaginaExcluirConta() {
  return (
    <PaginaLegal
      foto={{ src: "/fotos/tutora-celular.jpg", alt: "Tutora usando o celular ao lado do pet" }}
      titulo="Excluir a sua conta"
      resumo="Como apagar a sua conta do PetLive e os dados ligados a ela, com ou sem o app instalado."
      atualizado="25 de dezembro de 2026"
      secoes={SECOES}
    />
  );
}
