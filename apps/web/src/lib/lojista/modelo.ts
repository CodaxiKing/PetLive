// Modelo de negócio da conta do lojista: o porte (quantas lojas) e os ramos
// (o que vende). É perguntado no primeiro login e muda em Minha conta. Daqui
// sai o que o painel mostra. Arquivo sem dependências, para rodar nos testes.

export const PORTES = {
  unica: { nome: "Uma loja", descricao: "Um endereço, uma vitrine e uma agenda." },
  rede: { nome: "Mais de uma loja", descricao: "Várias unidades na mesma conta, com os números lado a lado." },
  autonomo: { nome: "Trabalho por conta própria", descricao: "Passeador, banho em domicílio ou outro serviço sem loja aberta ao público." },
} as const;
export type Porte = keyof typeof PORTES;

export type ModeloServico = "horario" | "passeio" | "dia" | "diarias";
export const MODELOS_SERVICO: Record<ModeloServico, { nome: string; descricao: string }> = {
  horario: { nome: "Por horário", descricao: "Banho, tosa, consulta: o tutor escolhe um horário livre." },
  passeio: { nome: "Passeio", descricao: "Passeios de 30 ou 60 minutos na região que você atende." },
  dia: { nome: "Creche por dia", descricao: "Dia inteiro ou meio período, com vagas por dia e pacotes." },
  diarias: { nome: "Hospedagem por diária", descricao: "Entrada e saída, preço por porte do pet e extras." },
};

type InfoRamo = { nome: string; descricao: string; oferece: "produtos" | "servicos" | "ambos"; modelos: readonly ModeloServico[] };
export const RAMOS = {
  petshop: { nome: "Petshop", descricao: "Ração, petiscos, higiene e acessórios.", oferece: "produtos", modelos: [] },
  clinica: { nome: "Clínica veterinária", descricao: "Consultas e vacinas por horário, emergência 24 h.", oferece: "ambos", modelos: ["horario"] },
  banho_tosa: { nome: "Banho e tosa", descricao: "Atendimento por horário.", oferece: "servicos", modelos: ["horario"] },
  creche: { nome: "Creche", descricao: "Dia inteiro ou meio período.", oferece: "servicos", modelos: ["dia"] },
  hotel: { nome: "Hotelzinho", descricao: "Hospedagem por diária.", oferece: "servicos", modelos: ["diarias"] },
  passeador: { nome: "Passeador", descricao: "Passeios com acompanhamento.", oferece: "servicos", modelos: ["passeio"] },
  outro: { nome: "Outro", descricao: "Outro negócio para pets.", oferece: "ambos", modelos: ["horario"] },
} as const satisfies Record<string, InfoRamo>;
export type Ramo = keyof typeof RAMOS;
const ORDEM_RAMOS = Object.keys(RAMOS) as Ramo[];

export type ContaLojista = { definido: boolean; porte: Porte | null; ramos: Ramo[]; limite_lojas: number; lojas_proprias: number };

function registro(v: unknown): v is Record<string, unknown> { return !!v && typeof v === "object" && !Array.isArray(v); }
const inteiro = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

/** Confere a resposta de `lojista_conta`. Resposta estranha nunca vira "conta sem modelo". */
export function conferirConta(valor: unknown): ContaLojista {
  if (!registro(valor) || typeof valor.definido !== "boolean" || !Array.isArray(valor.ramos) || !inteiro(valor.limite_lojas) || !inteiro(valor.lojas_proprias))
    throw new Error("Não foi possível conferir sua conta. Atualize o painel.");
  const porte = valor.porte;
  if (porte !== null && !(typeof porte === "string" && Object.hasOwn(PORTES, porte))) throw new Error("Modelo de negócio inválido. Atualize o painel.");
  const ramos = valor.ramos.map(r => {
    if (typeof r !== "string" || !Object.hasOwn(RAMOS, r)) throw new Error("Tipo de negócio inválido. Atualize o painel.");
    return r as Ramo;
  });
  if (valor.definido !== (porte !== null && ramos.length > 0)) throw new Error("Modelo de negócio incompleto. Atualize o painel.");
  return { definido: valor.definido, porte: porte as Porte | null, ramos: ORDEM_RAMOS.filter(r => ramos.includes(r)), limite_lojas: valor.limite_lojas, lojas_proprias: valor.lojas_proprias };
}

export type LojaDoModelo = { kind: string; oferece: string };
export type Recursos = {
  /** Vitrine de produtos, com estoque. */
  produtos: boolean;
  /** Serviços e, com eles, a agenda. */
  servicos: boolean;
  agenda: boolean;
  /** Retirada e entrega (só quem vende produtos numa loja). */
  entrega: boolean;
  /** Avisos de emergência a caminho (clínicas). */
  emergencias: boolean;
  /** Mostra a troca de loja e a lista de unidades. */
  variasLojas: boolean;
  /** Tem números de mais de uma loja para comparar. */
  consolidado: boolean;
  /** Ainda cabe mais uma loja no modelo escolhido. */
  novaLoja: boolean;
  /** Tipos de serviço que a loja pode criar. */
  modelosServico: ModeloServico[];
};

function ramoConhecido(kind: string): Ramo | null { return Object.hasOwn(RAMOS, kind) ? (kind as Ramo) : null; }

/**
 * O que o painel libera. Com uma loja escolhida, vale o cadastro dela (o que
 * oferece e o tipo); sem loja, valem os ramos da conta. O porte decide quantas
 * lojas cabem e se a conta trabalha com entrega.
 */
export function recursosDoPainel(conta: ContaLojista, loja: LojaDoModelo | null, totalLojas: number): Recursos {
  const ramoDaLoja = loja ? ramoConhecido(loja.kind) : null;
  const ramos = [...new Set<Ramo>([...(ramoDaLoja ? [ramoDaLoja] : []), ...conta.ramos])];
  const autonomo = conta.porte === "autonomo";
  const produtos = loja ? loja.oferece !== "servicos" : !autonomo && ramos.some(r => RAMOS[r].oferece !== "servicos");
  const servicos = loja ? loja.oferece !== "produtos" : ramos.some(r => RAMOS[r].oferece !== "produtos");
  const modelos = new Set<ModeloServico>(ramos.flatMap((r): readonly ModeloServico[] => RAMOS[r].modelos));
  if (servicos) modelos.add("horario");
  return {
    produtos, servicos, agenda: servicos,
    entrega: produtos && !autonomo,
    emergencias: loja ? loja.kind === "clinica" : conta.ramos.includes("clinica"),
    variasLojas: conta.porte === "rede" || totalLojas > 1,
    consolidado: totalLojas > 1,
    novaLoja: conta.lojas_proprias < conta.limite_lojas,
    modelosServico: servicos ? (Object.keys(MODELOS_SERVICO) as ModeloServico[]).filter(m => modelos.has(m)) : [],
  };
}

export type ItemMenu = { href: string; nome: string };
/** Menu lateral, na ordem. `temLoja` falso deixa só o que funciona sem loja. */
export function menuDoPainel(r: Recursos, temLoja: boolean): ItemMenu[] {
  const itens: ItemMenu[] = [{ href: "/lojista", nome: "Visão geral" }];
  if (temLoja) {
    itens.push({ href: "/lojista/solicitacoes", nome: "Solicitações" });
    if (r.produtos || r.servicos) itens.push({ href: "/lojista/catalogo", nome: r.produtos && r.servicos ? "Produtos e serviços" : r.produtos ? "Produtos" : "Serviços" });
    if (r.agenda) itens.push({ href: "/lojista/agenda", nome: "Agenda" });
    if (r.emergencias) itens.push({ href: "/lojista/emergencias", nome: "Emergências" });
  }
  if (r.variasLojas) itens.push({ href: "/lojista/lojas", nome: "Minhas lojas" });
  if (temLoja) itens.push({ href: "/lojista/configuracoes", nome: "Configurações da loja" });
  itens.push({ href: "/lojista/conta", nome: "Minha conta" });
  return itens;
}

/** Sugestão para o cadastro de uma loja nova, a partir dos ramos da conta. */
export function padraoDaLoja(conta: ContaLojista): { kind: Ramo; oferece: "produtos" | "servicos" | "ambos" } {
  const ramos: Ramo[] = conta.ramos.length ? conta.ramos : ["petshop"];
  const tipos = new Set(ramos.map(r => RAMOS[r].oferece));
  const oferece = tipos.size === 1 ? [...tipos][0] : "ambos";
  return { kind: ramos[0], oferece: conta.porte === "autonomo" ? "servicos" : oferece };
}

/** Ramos que fazem sentido para quem trabalha por conta própria (sem vitrine de produtos). */
export function ramosDoPorte(porte: Porte): Ramo[] {
  return porte === "autonomo" ? ORDEM_RAMOS.filter(r => RAMOS[r].oferece !== "produtos") : ORDEM_RAMOS;
}

/** O que muda no painel com o modelo escolhido, em frases para o lojista. */
export function resumoDoModelo(porte: Porte, ramos: Ramo[]): string[] {
  const conta: ContaLojista = { definido: true, porte, ramos, limite_lojas: porte === "rede" ? 5 : 1, lojas_proprias: 0 };
  const r = recursosDoPainel(conta, null, 0);
  const linhas: string[] = [];
  linhas.push(porte === "rede" ? "Até 5 lojas na mesma conta, com os números de todas lado a lado." : porte === "autonomo" ? "Um perfil de atendimento, sem loja aberta ao público." : "Uma loja com vitrine, pedidos e agenda.");
  if (r.produtos) linhas.push(r.entrega ? "Vitrine de produtos com estoque, retirada e entrega." : "Vitrine de produtos com estoque.");
  if (r.servicos) linhas.push(`Serviços e agenda: ${r.modelosServico.map(m => MODELOS_SERVICO[m].nome.toLowerCase()).join(", ")}.`);
  if (r.emergencias) linhas.push("Avisos de emergência a caminho da clínica.");
  return linhas;
}
