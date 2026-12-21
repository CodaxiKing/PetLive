// Chamadas do painel do lojista ao servidor. Tudo passa por funções do banco
// que conferem a equipe da loja; o site nunca lê as tabelas direto.
import type { SupabaseClient } from "@supabase/supabase-js";
import { conferirConta, type ContaLojista, type ModeloServico, type Porte, type Ramo } from "./modelo";

type Cliente = Pick<SupabaseClient, "rpc">;

/** Códigos em que a mensagem do banco já foi escrita para o lojista ler. */
const CODIGOS_COM_MENSAGEM = new Set(["22023", "42501", "23514", "23505", "P0001"]);
export class ErroPainel extends Error {
  constructor(mensagem: string, readonly dica: string | null = null) { super(mensagem); this.name = "ErroPainel"; }
}
/** Mensagem para mostrar na tela, venha o erro de onde vier. */
export function mensagemDoErro(e: unknown, padrao = "Não foi possível concluir. Confira a conexão e tente de novo."): string {
  return e instanceof ErroPainel ? e.message : padrao;
}

async function chamar<T>(cliente: Cliente, funcao: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await cliente.rpc(funcao, args);
  if (error) {
    // Erro cru do banco (regra de tabela violada) também usa esses códigos, mas vem em inglês: esse não vai para a tela.
    const cru = /violates|constraint|relation|column|syntax/i.test(error.message ?? "");
    if (error.code && CODIGOS_COM_MENSAGEM.has(error.code) && error.message && !cru) throw new ErroPainel(error.message, error.hint || null);
    throw new ErroPainel("Não foi possível concluir. Confira a conexão e tente de novo.");
  }
  return data as T;
}

// ---------- Conta e modelo de negócio ----------
export async function carregarConta(c: Cliente): Promise<ContaLojista> { return conferirConta(await chamar(c, "lojista_conta")); }
export async function salvarModelo(c: Cliente, porte: Porte, ramos: Ramo[]): Promise<ContaLojista> {
  return conferirConta(await chamar(c, "lojista_modelo_salvar", { p_porte: porte, p_ramos: ramos }));
}

// ---------- Loja ----------
export type Numeros = {
  aguardando: number; abertos: number; hoje: number; concluidos_30d: number;
  /** null para a equipe, que não vê faturamento. */
  faturamento_30d_cents: number | null;
  produtos_ativos: number; estoque_baixo: number; servicos_ativos: number;
};
export type StatusLoja = "rascunho" | "em_analise" | "aprovada" | "correcao_pedida" | "recusada" | "suspensa";
export type DadosLoja = {
  id: string; name: string; kind: Ramo; oferece: "produtos" | "servicos" | "ambos"; status: StatusLoja; motivo_status: string | null;
  is_open: boolean; address: string | null; neighborhood: string | null; city: string | null; lat: number | null; lng: number | null;
  phone: string | null; photo_url: string | null; responsavel: string | null; documento: string | null;
  response_deadline_min: number; auto_confirm: boolean; cancel_until_min: number;
  pickup_enabled: boolean; pickup_prepare_min: number;
  delivery_enabled: boolean; delivery_mode: "fixa" | "bairro" | "distancia"; delivery_fee_cents: number; delivery_radius_km: number;
  delivery_min_order_cents: number; delivery_free_over_cents: number | null; delivery_eta_min: number; delivery_eta_max: number;
  emergencia_24h: boolean; rating_avg: number | null; rating_count: number; aberta_agora: boolean;
};
export type Horario = { weekday: number; opens: string; closes: string };
export type Folga = { id: number; starts_at: string; ends_at: string; reason: string | null };
export type DocumentoLoja = { id: string; tipo: string; status: "enviado" | "aceito" | "recusado"; criado_em: string };
export type Checklist = Record<"dados" | "endereco" | "contato" | "documentos" | "catalogo" | "horarios" | "canal", boolean>;
export type Painel = {
  papel: "owner" | "manager" | "staff"; loja: DadosLoja; horarios: Horario[]; folgas: Folga[];
  documentos: DocumentoLoja[]; checklist: Checklist; numeros: Numeros;
};
export const carregarPainel = (c: Cliente, loja: string) => chamar<Painel>(c, "loja_painel", { p_store: loja });

export type LojaResumo = { id: string; name: string; kind: Ramo; status: StatusLoja; role: "owner" | "manager" | "staff"; city: string | null;
  rating_avg: number | null; rating_count: number; numeros: Numeros };
export type Resumo = { lojas: LojaResumo[]; total: Pick<Numeros, "aguardando" | "abertos" | "hoje" | "concluidos_30d"> & { faturamento_30d_cents: number } };
export const carregarResumo = (c: Cliente) => chamar<Resumo>(c, "lojista_resumo");

export const criarLoja = (c: Cliente, d: { nome: string; kind: Ramo; oferece: string; documento: string; responsavel: string }) =>
  chamar<string>(c, "loja_criar", { p_nome: d.nome, p_kind: d.kind, p_oferece: d.oferece, p_documento: d.documento, p_responsavel: d.responsavel });
/** Só os campos enviados mudam. Status, nota e lugar do mapa não são editáveis. */
export const atualizarLoja = (c: Cliente, loja: string, campos: Partial<Omit<DadosLoja, "id" | "status" | "motivo_status" | "documento" | "emergencia_24h" | "rating_avg" | "rating_count" | "aberta_agora">>) =>
  chamar<null>(c, "loja_atualizar", { p_store: loja, p_campos: campos });
export const enviarParaAnalise = (c: Cliente, loja: string) => chamar<null>(c, "loja_enviar_analise", { p_store: loja });
export const registrarDocumento = (c: Cliente, loja: string, tipo: string, caminho: string) =>
  chamar<string>(c, "loja_documento_registrar", { p_store: loja, p_tipo: tipo, p_path: caminho });
export const marcarEmergencia24h = (c: Cliente, loja: string, ativo: boolean) => chamar<null>(c, "loja_emergencia_24h", { p_store: loja, p_ativo: ativo });

export const salvarHorarios = (c: Cliente, loja: string, horarios: Horario[]) => chamar<null>(c, "loja_horarios_salvar", { p_store: loja, p_horarios: horarios });
export const salvarFolga = (c: Cliente, loja: string, inicio: string, fim: string, motivo: string | null) =>
  chamar<number>(c, "loja_folga_salvar", { p_store: loja, p_inicio: inicio, p_fim: fim, p_motivo: motivo });
export const removerFolga = (c: Cliente, id: number) => chamar<null>(c, "loja_folga_remover", { p_id: id });

// ---------- Solicitações e agenda ----------
export type StatusSolicitacao = "enviada" | "confirmada" | "recusada" | "expirada" | "cancelada" | "pronta" | "em_entrega" | "em_andamento" | "concluida" | "nao_compareceu";
export type Solicitacao = {
  id: string; numero: number; status: StatusSolicitacao; kind: "produto" | "servico"; fulfillment: "retirada" | "entrega" | null;
  subtotal_cents: number; delivery_fee_cents: number; discount_cents: number; total_cents: number;
  pay_method: "pix_app" | "na_loja"; pago: boolean; message: string | null; motivo: string | null; endereco: string | null;
  expira_em: string | null; criado_em: string; atualizado_em: string; starts_at: string | null; ends_at: string | null;
  servico: { id: string; name: string; modelo: ModeloServico } | null; extras: unknown; dias: string[];
  pet: { nome: string; especie: "cao" | "gato" } | null; tutor: string | null;
  itens: { nome: string; qty: number; unit_cents: number }[];
  eventos: { status: string; at: string; reason: string | null }[];
};
export type FiltroSolicitacoes = "aguardando" | "abertas" | "encerradas";
export const listarSolicitacoes = (c: Cliente, loja: string, filtro: FiltroSolicitacoes) =>
  chamar<Solicitacao[]>(c, "loja_solicitacoes", { p_store: loja, p_filtro: filtro });
/** Muda o status. Recusar e "não compareceu" pedem motivo; concluir uma entrega pede o código de 4 dígitos do tutor. */
export const mudarSolicitacao = (c: Cliente, id: string, para: StatusSolicitacao, motivo: string | null = null, codigo: string | null = null) =>
  chamar<{ id: string; status: StatusSolicitacao }>(c, "solicitacao_mudar", { p_id: id, p_para: para, p_motivo: motivo, p_codigo: codigo });

export type Agenda = { de: string; dias: number; reservas: Solicitacao[]; folgas: Folga[] };
export const carregarAgenda = (c: Cliente, loja: string, de: string, dias: number) => chamar<Agenda>(c, "loja_agenda", { p_store: loja, p_de: de, p_dias: dias });

// ---------- Emergências (clínicas) ----------
export type Emergencia = {
  id: string; status: "enviada" | "vista" | "preparando" | "pronta" | "indisponivel" | "chegou" | "cancelada" | "expirada" | string;
  eta_min: number | null; eta_at: string | null; resposta: string | null; criado_em: string;
  /** Preenchido quando o tutor trocou de clínica: este aviso deixou de valer. */
  substituido_por: string | null;
  pet: { id: string; nome: string } | null; ficha: { codigo: string; expira_em: string } | null; telefone_tutor: string | null;
};
export const listarEmergencias = (c: Cliente, loja: string) => chamar<Emergencia[]>(c, "loja_emergencias", { p_store: loja });
export const responderEmergencia = (c: Cliente, id: string, status: "vista" | "preparando" | "pronta" | "indisponivel", mensagem: string | null = null) =>
  chamar<null>(c, "sos_chegada_responder", { p_id: id, p_status: status, p_mensagem: mensagem });

// ---------- Catálogo ----------
export const CATEGORIAS_PRODUTO = { racao: "Ração", petiscos: "Petiscos", higiene: "Higiene", acessorios: "Acessórios", brinquedos: "Brinquedos", farmacia: "Farmácia", outros: "Outros" } as const;
export type CategoriaProduto = keyof typeof CATEGORIAS_PRODUTO;
export const VENDAS_PRODUTO = { app: "Vende pelo app", local_com_receita: "Só na loja, com receita", oculto: "Não aparece" } as const;
export type Produto = {
  id: string; name: string; categoria: CategoriaProduto; description: string | null; price_cents: number; photo_url: string | null; barcode: string | null;
  venda: keyof typeof VENDAS_PRODUTO; receita_msg: string | null; mostrar_preco: boolean; mostrar_estoque: boolean; mensagem_tutor: string | null;
  stock: number; stock_min: number; hide_when_zero: boolean; active: boolean; bloqueado_admin: boolean; atualizado_em: string;
};
export type CamposProduto = Partial<Omit<Produto, "id" | "photo_url" | "bloqueado_admin" | "atualizado_em">>;
export const listarProdutos = (c: Cliente, loja: string) => chamar<Produto[]>(c, "loja_produtos", { p_store: loja });
/** `id` nulo cria. Devolve o id do produto. */
export const salvarProduto = (c: Cliente, loja: string, id: string | null, campos: CamposProduto) =>
  chamar<string>(c, "loja_produto_salvar", { p_store: loja, p_id: id, p_campos: campos });
export const acertarEstoque = (c: Cliente, id: string, estoque: number) => chamar<null>(c, "loja_produto_estoque", { p_id: id, p_estoque: estoque });

export type RegrasPasseio = { price_30_cents: number; price_60_cents: number; radius_km: number; max_pets: number; weekdays: number[]; window_start: string; window_end: string };
export type PlanoCreche = { period: "dia" | "meio"; price_cents: number; package_days: number | null; package_cents: number | null };
export type ExtraHotel = { id?: string; nome: string; price_cents: number; por_dia: boolean; active?: boolean };
export type Servico = {
  id: string; name: string; description: string | null; modelo: ModeloServico; duration_min: number | null; capacity: number; buffer_min: number;
  price_cents: number | null; active: boolean; requires_vaccines: boolean; tipo_clinico: "consulta" | "vacina" | "retorno" | null;
  entrada_ate: string | null; retirada_desde: string | null;
  tarifas: Partial<Record<"pequeno" | "medio" | "grande", number>>; extras: ExtraHotel[]; planos: PlanoCreche[]; passeio: RegrasPasseio | null;
};
export type CamposServico = Partial<Omit<Servico, "id" | "passeio" | "tipo_clinico" | "entrada_ate" | "retirada_desde">> &
  { passeio?: RegrasPasseio; tipo_clinico?: Servico["tipo_clinico"] | ""; entrada_ate?: string; retirada_desde?: string };
export const listarServicos = (c: Cliente, loja: string) => chamar<Servico[]>(c, "loja_servicos", { p_store: loja });
/** `id` nulo cria (o modelo vai em `campos.modelo` e não muda depois). Devolve o id do serviço. */
export const salvarServico = (c: Cliente, loja: string, id: string | null, campos: CamposServico) =>
  chamar<string>(c, "loja_servico_salvar", { p_store: loja, p_id: id, p_campos: campos });
