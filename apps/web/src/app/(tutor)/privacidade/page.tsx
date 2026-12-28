import type { Metadata } from "next";
import { PaginaLegal } from "@/components/PaginaLegal";

export const metadata: Metadata = {
  title: "Política de privacidade",
  description:
    "O que o PetLive coleta, para que usa, com quem compartilha e por quanto tempo guarda seus dados.",
};

const SECOES = [
  {
    titulo: "Escopo desta política",
    paragrafos: [
      "Esta Política de Privacidade descreve como o PetLive trata dados pessoais de tutores, conforme a Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018). Ela se aplica ao aplicativo, ao site e aos canais de atendimento.",
    ],
  },
  {
    titulo: "Dados que coletamos",
    itens: [
      "Cadastro: nome e e-mail. Se você fornecer, também foto do perfil, telefone, cidade e o nome e telefone de um contato de emergência. Quem entra com Google ou Apple nos envia o nome e o e-mail dessa conta.",
      "Dados do pet: nome, espécie, raça, data de nascimento, peso, fotos, vacinas, vermífugos, medicamentos, consultas, alimentação, comportamento, documentos, despesas e lembretes.",
      "Localização: explicada na próxima seção.",
      "Conteúdo que você publica: posts, comentários, fotos, eventos, avaliações e alertas de pet perdido. Outras pessoas podem ver esse conteúdo. As mensagens trocadas com uma loja são vistas por você e pela loja.",
      "Pedidos e reservas em lojas: itens, endereço de entrega, mensagens, valor e situação do pagamento. No Pix, pedimos nome e CPF, que vão direto ao provedor de pagamento. O PetLive não guarda o seu CPF.",
      "Assinatura Premium: plano, período, valor e situação. O pagamento é feito pela loja de aplicativos, e não recebemos os dados do seu cartão.",
      "Uso do app: quando você abre o app, conclui lembretes e usa funções como o SOS e os guias de emergência, para medir se o app ajuda.",
      "Técnicos: identificador do aparelho para enviar notificações e, quando a coleta de falhas está ativa, dados do erro, como modelo do celular e versão do app.",
    ],
  },
  {
    titulo: "Localização",
    paragrafos: [
      "A localização é opcional e só é usada com a sua permissão. Você pode desligá-la nas configurações do celular, e o restante do app continua funcionando.",
    ],
    itens: [
      "Mapa e SOS: usamos a sua posição para buscar clínicas, lojas e lugares por perto.",
      "Passeios, inclusive em segundo plano: se você ligar a opção Gravar com a tela apagada e iniciar um passeio, o PetLive coleta a sua localização precisa para registrar o trajeto, mesmo com a tela apagada ou o app em segundo plano. Uma notificação fica visível durante a gravação. Pausar ou finalizar o passeio encerra a coleta.",
      "O trajeto fica no seu aparelho. Ele só vai para a sua conta se você escolher sincronizar os passeios. Você pode apagar os dois na tela de passeios.",
      "Passeio contratado em uma loja: quando a loja registra o trajeto, a posição do passeador durante o passeio é guardada na reserva e aparece para você e para a equipe da loja. O trajeto é apagado junto com a reserva ou com a exclusão da sua conta.",
      "Avisos da sua região (pets perdidos, eventos e clima): se você ligar esses avisos, guardamos só uma posição aproximada da sua região. Você pode desligá-los quando quiser.",
      "Pet perdido e QR da coleira: o local informado no alerta aparece para quem ajuda na busca. Quem encontra o pet pode enviar a própria posição pela página do QR, e nós a mostramos aos responsáveis pelo pet.",
      "Não usamos a sua localização para publicidade nem a vendemos.",
    ],
  },
  {
    titulo: "Para que usamos os dados",
    itens: [
      "Fornecer o serviço: criar sua conta, sincronizar a carteira de saúde do pet e enviar lembretes que você cadastrou.",
      "Mapa, SOS e passeios: mostrar lugares por perto e registrar o trajeto que você decidir gravar.",
      "Pedidos, reservas e pagamentos: enviar a sua solicitação à loja, entregar, cobrar e atender você.",
      "Comunidade e pet perdido: publicar o que você envia e analisar denúncias.",
      "Assinatura: liberar os recursos do Premium e cuidar de renovação e cancelamento.",
      "Segurança e prevenção a fraude.",
      "Cumprir obrigações legais e responder a ordens de autoridade.",
      "Melhorar o produto, sempre que possível com dados agregados ou anonimizados.",
    ],
  },
  {
    titulo: "Base legal do tratamento",
    paragrafos: [
      "Tratamos dados com fundamento na execução do contrato (art. 7º, V), no consentimento (art. 7º, I) — dado no ato do cadastro, com o aceite dos termos — e no cumprimento de obrigação legal (art. 7º, II).",
      "O consentimento pode ser revogado a qualquer momento, sem prejudicar a licitude do tratamento anterior.",
    ],
  },
  {
    titulo: "Compartilhamento",
    itens: [
      "Com as pessoas que você escolher: família, cuidadores e quem recebe a ficha, a carteirinha ou lê o QR da coleira. Você pode encerrar esses acessos no app.",
      "Com a clínica ou loja, quando você faz um pedido, uma reserva ou avisa que está a caminho: apenas os dados necessários ao atendimento.",
      "Com autoridades públicas, quando exigido por lei.",
      "Nunca vendemos os seus dados pessoais nem os usamos para publicidade de terceiros.",
    ],
  },
  {
    titulo: "Empresas que nos ajudam",
    paragrafos: [
      "Estas empresas tratam dados em nosso nome ou para concluir algo que você pediu, e recebem só o necessário. Algumas ficam fora do Brasil, então pode haver transferência internacional de dados.",
    ],
    itens: [
      "Supabase: conta, banco de dados e arquivos.",
      "Google: login, mapas, busca de lugares, notificações no Android e assinatura pelo Google Play. A Apple faz o login e a assinatura no iPhone.",
      "Geoapify e Overpass (dados do OpenStreetMap): busca de clínicas, lojas e lugares. Recebem só a região aproximada da busca, sem dados da sua conta.",
      "Nominatim (OpenStreetMap): localiza no mapa o endereço ou bairro que você digita, quando o celular não consegue. Recebe o texto digitado e, se houver, a posição usada no mapa, para achar primeiro o que está perto.",
      "OpenFreeMap e VersaTiles: imagens do mapa. Recebem o endereço de internet (IP) do aparelho e a área do mapa que você abre.",
      "MET Norway: previsão do tempo. Recebe só a região aproximada que você escolheu, sem dados da sua conta.",
      "Cloudflare: entrega e proteção do site. Recebe o endereço de internet (IP) de quem visita.",
      "Expo: envio de notificações e atualizações do app.",
      "RevenueCat: controle da assinatura Premium.",
      "Asaas: cobrança por Pix nos pedidos.",
      "Anthropic: leitura da foto do cartão de vacina e comparação da foto de um pet encontrado, só quando você usa essas funções. Não guardamos a foto enviada para a leitura.",
      "Sentry: registro de falhas do app, quando ativo.",
    ],
  },
  {
    titulo: "Armazenamento e segurança",
    paragrafos: [
      "Os dados são armazenados em infraestrutura Supabase com controle de acesso por linha (RLS), tráfego criptografado em trânsito e backups periódicos.",
      "Ainda que adotemos medidas razoáveis, nenhum sistema é imune a incidentes; em caso de violação com risco relevante, notificaremos você e a ANPD conforme a lei.",
    ],
  },
  {
    titulo: "Retenção e descarte",
    paragrafos: [
      "Mantemos os seus dados enquanto a conta existir. Alguns têm prazo menor:",
    ],
    itens: [
      "Registros de uso do app: 13 meses.",
      "Histórico de notificações: 30 dias.",
      "Localização enviada por quem leu o QR da coleira: 30 dias.",
      "Mensagens dos formulários do site: até 12 meses.",
    ],
  },
  {
    titulo: "Exclusão da conta",
    paragrafos: [
      "Você pode excluir a conta no app, em Perfil › Privacidade e dados › Excluir minha conta, ou pelo site, mesmo sem o app instalado. A conta e os dados são apagados 30 dias depois do pedido, e até lá você pode cancelar.",
      "Depois da exclusão, guardamos apenas registros financeiros de assinaturas, sem ligação com a sua conta no PetLive, e o comprovante de que a exclusão foi feita. Lojas e provedores de pagamento podem manter os próprios registros quando a lei exige.",
    ],
    link: { texto: "Como excluir a sua conta", href: "/excluir-conta" },
  },
  {
    titulo: "Site: cookies e formulários",
    itens: [
      "Cookies essenciais: guardam só a sua escolha sobre cookies. Não identificam você.",
      "Cookies de medição (Google Analytics): só são usados se você tocar em Aceitar no aviso do site, com IP anonimizado e sem publicidade. Você muda a escolha a qualquer momento em Preferências de cookies, no rodapé.",
      "Formulários de contato e de interesse de lojistas: guardamos nome, e-mail, telefone (se você informar) e o que você escrever (e, no caso de lojas, nome, tipo e cidade da loja) só para responder. Apagamos em até 12 meses, ou antes, se você pedir.",
    ],
  },
  {
    titulo: "Seus direitos",
    paragrafos: [
      "Você pode solicitar confirmação de tratamento, acesso, correção, anonimização, portabilidade, eliminação e revogação do consentimento. A página Direitos na LGPD explica como exercer cada um.",
    ],
  },
  {
    titulo: "Idade mínima",
    paragrafos: [
      "O PetLive é para maiores de 18 anos. Se soubermos que uma conta é de criança ou adolescente, apagaremos os dados.",
    ],
  },
  {
    titulo: "Encarregado de dados (DPO)",
    paragrafos: [
      "Canal oficial: dpo@petlive.app. Responderemos às suas solicitações nos prazos previstos em lei.",
    ],
  },
  {
    titulo: "Alterações desta política",
    paragrafos: [
      "Atualizaremos esta página sempre que a prática de dados mudar. Mudanças relevantes serão avisadas no aplicativo. A data da última atualização aparece no topo desta página.",
    ],
  },
];

export default function PaginaPrivacidade() {
  return (
    <PaginaLegal
      foto={{ src: "/fotos/gato-janela.jpg", alt: "Gatinho laranja sentado junto à janela" }}
      titulo="Política de privacidade"
      resumo="Como coletamos, usamos, compartilhamos e protegemos os dados de você e do seu pet."
      atualizado="28 de dezembro de 2026"
      secoes={SECOES}
    />
  );
}
