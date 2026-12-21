// Regras do catálogo do lojista, sem tela: o que o formulário guarda, como vira
// o que o servidor recebe e o que é conferido antes de enviar. Os limites são os
// das tabelas products, services, lodging_rates, service_extras, daycare_plans e
// walk_rules, e das funções loja_produto_salvar e loja_servico_salvar.
import { centavos, inteiro, reais, textoDeCentavos } from "@/lib/lojista/formato";
import type { ModeloServico } from "@/lib/lojista/modelo";
import type { CamposProduto, CamposServico, CategoriaProduto, ExtraHotel, PlanoCreche, Produto, Servico } from "@/lib/lojista/painel";

/** Mensagem por campo. Linhas de lista usam "pacote:3:dias", "extra:2:nome". */
export type Erros = Record<string, string>;
export type Lido<T> = { campos: T; erros: null } | { campos: null; erros: Erros };

export const ESTOQUE_MAX = 1_000_000;
export const PORTES_HOTEL = [
  { chave: "pequeno", nome: "Pequeno (até 10 kg)" },
  { chave: "medio", nome: "Médio (de 10 a 25 kg)" },
  { chave: "grande", nome: "Grande (acima de 25 kg)" },
] as const;
export const TIPOS_CLINICOS = { consulta: "Consulta", vacina: "Vacina", retorno: "Retorno" } as const;
/** Dia, meio período e pacotes somados (limite de loja_servico_salvar). */
export const PLANOS_MAX = 12;
export const EXTRAS_MAX = 20;

/** Só as chaves que mudaram. Sem `antes` (criação, ou cadastro antigo incompleto), vai tudo. */
export function soMudancas<T extends object>(antes: T | null, depois: T): Partial<T> {
  if (!antes) return depois;
  const mudou: Partial<T> = {};
  for (const k of Object.keys(depois) as (keyof T)[]) if (JSON.stringify(antes[k]) !== JSON.stringify(depois[k])) mudou[k] = depois[k];
  return mudou;
}

function conferirTexto(e: Erros, chave: string, texto: string, max: number) {
  if (texto.length > max) e[chave] = `Use no máximo ${max} letras. Tem ${texto.length}.`;
}
const temErro = (e: Erros) => Object.keys(e).length > 0;

// ---------- Produtos ----------
/** A mesma conta do aviso de estoque baixo da visão geral (loja_numeros). */
export function estoqueBaixo(p: Produto): boolean { return p.active && p.venda === "app" && p.stock <= p.stock_min; }

export type FormProduto = {
  name: string; categoria: CategoriaProduto; description: string; preco: string; barcode: string; venda: Produto["venda"]; receita_msg: string;
  mostrar_preco: boolean; mostrar_estoque: boolean; mensagem_tutor: string; estoque: string; estoque_min: string; hide_when_zero: boolean; active: boolean;
};
/** Produto novo começa com os mesmos padrões da tabela. */
export function formDoProduto(p: Produto | null): FormProduto {
  if (!p) return { name: "", categoria: "outros", description: "", preco: "", barcode: "", venda: "app", receita_msg: "", mostrar_preco: true,
    mostrar_estoque: false, mensagem_tutor: "", estoque: "0", estoque_min: "0", hide_when_zero: true, active: true };
  return { name: p.name, categoria: p.categoria, description: p.description ?? "", preco: textoDeCentavos(p.price_cents), barcode: p.barcode ?? "",
    venda: p.venda, receita_msg: p.receita_msg ?? "", mostrar_preco: p.mostrar_preco, mostrar_estoque: p.mostrar_estoque,
    mensagem_tutor: p.mensagem_tutor ?? "", estoque: String(p.stock), estoque_min: String(p.stock_min), hide_when_zero: p.hide_when_zero, active: p.active };
}
/** O aviso da receita só vai quando o produto é vendido com receita; fora disso o que está guardado não muda. */
export function lerProduto(f: FormProduto): Lido<CamposProduto> {
  const e: Erros = {};
  const name = f.name.trim(), description = f.description.trim(), barcode = f.barcode.trim(), receita = f.receita_msg.trim(), mensagem = f.mensagem_tutor.trim();
  if (name.length < 2) e.name = "Informe o nome do produto."; else conferirTexto(e, "name", name, 120);
  conferirTexto(e, "description", description, 1000);
  conferirTexto(e, "barcode", barcode, 40);
  conferirTexto(e, "mensagem_tutor", mensagem, 300);
  const price_cents = centavos(f.preco);
  if (price_cents === null) e.preco = "Informe o preço, como 12,50.";
  const stock = inteiro(f.estoque, 0, ESTOQUE_MAX), stock_min = inteiro(f.estoque_min, 0, ESTOQUE_MAX);
  if (stock === null) e.estoque = "Use um número inteiro, de 0 a 1.000.000.";
  if (stock_min === null) e.estoque_min = "Use um número inteiro, de 0 a 1.000.000.";
  const comReceita = f.venda === "local_com_receita";
  if (comReceita) conferirTexto(e, "receita_msg", receita, 300);
  if (temErro(e)) return { campos: null, erros: e };
  return { erros: null, campos: {
    name, categoria: f.categoria, description: description || null, price_cents: price_cents ?? 0, barcode: barcode || null, venda: f.venda,
    ...(comReceita ? { receita_msg: receita || null } : {}),
    mostrar_preco: f.mostrar_preco, mostrar_estoque: f.mostrar_estoque, mensagem_tutor: mensagem || null,
    stock: stock ?? 0, stock_min: stock_min ?? 0, hide_when_zero: f.hide_when_zero, active: f.active,
  } };
}

// ---------- Serviços ----------
export type LinhaPacote = { chave: number; period: PlanoCreche["period"]; dias: string; preco: string };
export type LinhaExtra = { chave: number; nome: string; preco: string; por_dia: boolean };
export type FormServico = {
  name: string; description: string; requires_vaccines: boolean;
  // por horário
  duracao: string; preco: string; intervalo: string; tipo_clinico: keyof typeof TIPOS_CLINICOS | "";
  // por horário (pets ao mesmo tempo), creche (vagas por dia) e hospedagem (vagas por noite)
  capacidade: string;
  // creche e hospedagem
  entrada_ate: string; retirada_desde: string;
  // passeio
  preco30: string; preco60: string; raio: string; max_pets: string; dias: number[]; inicio: string; fim: string;
  // creche
  preco_dia: string; preco_meio: string; pacotes: LinhaPacote[];
  // hospedagem
  tarifas: Record<(typeof PORTES_HOTEL)[number]["chave"], string>; extras: LinhaExtra[];
};

/** "2.5" -> "2,5". */
const comVirgula = (n: number) => String(n).replace(".", ",");
/** "2,5" ou "3" -> número com uma casa, maior que zero e até `max`. */
export function umaCasa(texto: string, max: number): number | null {
  const t = texto.trim();
  if (!/^\d{1,3}([.,]\d)?$/.test(t)) return null;
  const n = Number(t.replace(",", "."));
  return n > 0 && n <= max ? n : null;
}
/** "07:30" -> 450. */
export function minutosDoDia(hora: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)/.exec(hora);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function formDoServico(s: Servico | null, modelo: ModeloServico): FormServico {
  const planos = s?.planos ?? [], w = s?.passeio ?? null, tarifas = s?.tarifas ?? {};
  const avulso = (periodo: PlanoCreche["period"]) => textoDeCentavos(planos.find(p => p.period === periodo && p.package_days == null)?.price_cents);
  return {
    name: s?.name ?? "", description: s?.description ?? "", requires_vaccines: s?.requires_vaccines ?? false,
    duracao: s?.duration_min == null ? "" : String(s.duration_min), preco: textoDeCentavos(s?.price_cents),
    intervalo: String(s?.buffer_min ?? 0), tipo_clinico: s?.tipo_clinico ?? "",
    // Vagas de creche e hospedagem não têm um padrão que sirva: o lojista informa.
    capacidade: s ? String(s.capacity) : modelo === "horario" ? "1" : "",
    entrada_ate: s?.entrada_ate ?? "", retirada_desde: s?.retirada_desde ?? "",
    preco30: textoDeCentavos(w?.price_30_cents), preco60: textoDeCentavos(w?.price_60_cents), raio: comVirgula(w?.radius_km ?? 3),
    max_pets: String(w?.max_pets ?? 3), dias: w?.weekdays ?? [1, 2, 3, 4, 5], inicio: w?.window_start ?? "07:00", fim: w?.window_end ?? "19:00",
    preco_dia: avulso("dia"), preco_meio: avulso("meio"),
    pacotes: planos.filter(p => p.package_days != null).map((p, i) => ({ chave: i + 1, period: p.period, dias: String(p.package_days), preco: textoDeCentavos(p.package_cents) })),
    tarifas: { pequeno: textoDeCentavos(tarifas.pequeno), medio: textoDeCentavos(tarifas.medio), grande: textoDeCentavos(tarifas.grande) },
    // Extra desligado é histórico de reserva antiga, não volta para a lista.
    extras: (s?.extras ?? []).filter(x => x.active !== false).map((x, i) => ({ chave: i + 1, nome: x.nome, preco: textoDeCentavos(x.price_cents), por_dia: x.por_dia })),
  };
}

/** Preço obrigatório e maior que zero (diária, passeio, plano de creche). */
function precoCheio(e: Erros, chave: string, texto: string, falta: string): number {
  const v = centavos(texto);
  if (v === null || v <= 0) { e[chave] = falta; return 0; }
  return v;
}
function vagas(e: Erros, texto: string, falta: string): number {
  const v = inteiro(texto, 1, 200);
  if (v === null) e.capacidade = falta;
  return v ?? 1;
}
/** Horário opcional de entrada ou saída; vazio limpa o que estava guardado. */
function horaOpcional(e: Erros, chave: string, texto: string): string {
  if (texto && minutosDoDia(texto) === null) e[chave] = "Horário inválido.";
  return texto.slice(0, 5);
}

/**
 * Confere o formulário e monta o que `loja_servico_salvar` recebe para o tipo.
 * `clinica` liga o tipo clínico, que o servidor recusa nas outras lojas.
 */
export function lerServico(modelo: ModeloServico, f: FormServico, clinica: boolean): Lido<CamposServico> {
  const e: Erros = {};
  const name = f.name.trim(), description = f.description.trim();
  if (name.length < 2) e.name = "Informe o nome do serviço."; else conferirTexto(e, "name", name, 120);
  conferirTexto(e, "description", description, 1000);
  const campos: CamposServico = { name, description: description || null };

  if (modelo === "horario") {
    const duration_min = inteiro(f.duracao, 5, 1440), price_cents = centavos(f.preco), buffer_min = inteiro(f.intervalo, 0, 240);
    if (duration_min === null) e.duracao = "Informe a duração, de 5 a 1440 minutos.";
    if (price_cents === null) e.preco = "Informe o preço, como 80,00. Use 0 se não cobra.";
    if (buffer_min === null) e.intervalo = "Use de 0 a 240 minutos.";
    Object.assign(campos, { duration_min, price_cents, capacity: vagas(e, f.capacidade, "Informe quantos pets, de 1 a 200."), buffer_min: buffer_min ?? 0,
      requires_vaccines: f.requires_vaccines } satisfies CamposServico);
    if (clinica) campos.tipo_clinico = f.tipo_clinico;
  }

  if (modelo === "passeio") {
    const price_30_cents = precoCheio(e, "preco30", f.preco30, "Informe o preço do passeio de 30 minutos.");
    const price_60_cents = precoCheio(e, "preco60", f.preco60, "Informe o preço do passeio de 60 minutos.");
    const radius_km = umaCasa(f.raio, 30), max_pets = inteiro(f.max_pets, 1, 8);
    if (radius_km === null) e.raio = "Informe a distância, até 30 km. Pode ter uma casa, como 2,5.";
    if (max_pets === null) e.max_pets = "Use de 1 a 8 pets.";
    const weekdays = [...new Set(f.dias)].filter(d => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => a - b);
    if (!weekdays.length) e.dias = "Marque pelo menos um dia da semana.";
    const ini = minutosDoDia(f.inicio), fim = minutosDoDia(f.fim);
    if (ini === null) e.inicio = "Informe a hora de início.";
    if (fim === null) e.fim = "Informe a hora de término.";
    else if (ini !== null && fim <= ini) e.fim = "O término precisa ser depois do início.";
    // Os horários saem de 30 em 30 minutos e o passeio tem de caber: com menos de 1 hora o de 60 minutos nunca aparece.
    else if (ini !== null && fim - ini < 60) e.fim = "Deixe pelo menos 1 hora, para caber o passeio de 60 minutos.";
    campos.passeio = { price_30_cents, price_60_cents, radius_km: radius_km ?? 3, max_pets: max_pets ?? 3, weekdays, window_start: f.inicio.slice(0, 5), window_end: f.fim.slice(0, 5) };
  }

  if (modelo === "dia" || modelo === "diarias") {
    campos.capacity = vagas(e, f.capacidade, modelo === "dia" ? "Informe as vagas por dia, de 1 a 200." : "Informe as vagas por noite, de 1 a 200.");
    campos.entrada_ate = horaOpcional(e, "entrada_ate", f.entrada_ate);
    campos.retirada_desde = horaOpcional(e, "retirada_desde", f.retirada_desde);
    campos.requires_vaccines = f.requires_vaccines;
  }

  if (modelo === "dia") {
    const dia = precoCheio(e, "preco_dia", f.preco_dia, "Informe o preço do dia inteiro.");
    const meio = f.preco_meio.trim() ? precoCheio(e, "preco_meio", f.preco_meio, "Preço inválido. Use o formato 45,00 ou deixe vazio.") : 0;
    const planos: PlanoCreche[] = [];
    if (dia) planos.push({ period: "dia", price_cents: dia, package_days: null, package_cents: null });
    if (meio) planos.push({ period: "meio", price_cents: meio, package_days: null, package_cents: null });
    const vistos = new Set<string>();
    for (const p of f.pacotes) {
      const dias = inteiro(p.dias, 2, 31), base = p.period === "dia" ? dia : meio;
      const valor = precoCheio(e, `pacote:${p.chave}:preco`, p.preco, "Informe o preço do pacote.");
      if (dias === null) e[`pacote:${p.chave}:dias`] = "Use de 2 a 31 dias.";
      // O app procura o pacote pelo período e pelo número de dias: dois iguais deixariam o preço incerto.
      else if (vistos.has(`${p.period}:${dias}`)) e[`pacote:${p.chave}:dias`] = "Já existe um pacote com esse período e esses dias.";
      else vistos.add(`${p.period}:${dias}`);
      if (p.period === "meio" && !f.preco_meio.trim()) e[`pacote:${p.chave}:period`] = "Informe antes o preço do meio período.";
      if (dias !== null && valor && base) planos.push({ period: p.period, price_cents: base, package_days: dias, package_cents: valor });
    }
    if ((dia ? 1 : 0) + (f.preco_meio.trim() ? 1 : 0) + f.pacotes.length > PLANOS_MAX)
      e.pacotes = `Cabem ${PLANOS_MAX} preços no total, contando o dia, o meio período e os pacotes. Remova algum pacote.`;
    campos.planos = planos;
  }

  if (modelo === "diarias") {
    campos.tarifas = Object.fromEntries(PORTES_HOTEL.map(p => [p.chave, precoCheio(e, `tarifa:${p.chave}`, f.tarifas[p.chave], "Informe a diária deste porte.")]));
    const nomes = new Set<string>();
    const extras: ExtraHotel[] = [];
    for (const x of f.extras) {
      const nome = x.nome.trim(), price_cents = centavos(x.preco);
      if (nome.length < 2) e[`extra:${x.chave}:nome`] = "Informe o nome do extra.";
      else if (nome.length > 60) e[`extra:${x.chave}:nome`] = "Use no máximo 60 letras.";
      else if (nomes.has(nome.toLowerCase())) e[`extra:${x.chave}:nome`] = "Já existe um extra com esse nome.";
      else nomes.add(nome.toLowerCase());
      if (price_cents === null) e[`extra:${x.chave}:preco`] = "Informe o preço, como 50,00.";
      extras.push({ nome, price_cents: price_cents ?? 0, por_dia: x.por_dia });
    }
    if (extras.length > EXTRAS_MAX) e.extras = `No máximo ${EXTRAS_MAX} extras.`;
    campos.extras = extras;
  }

  return temErro(e) ? { campos: null, erros: e } : { campos, erros: null };
}

/** Preço em uma linha, para a lista. */
export function resumoDoPreco(s: Servico): string {
  if (s.modelo === "horario") return s.price_cents == null || s.duration_min == null ? "Falta informar duração e preço" : `${reais(s.price_cents)} · ${s.duration_min} min`;
  if (s.modelo === "passeio") return s.passeio ? `30 min ${reais(s.passeio.price_30_cents)} · 60 min ${reais(s.passeio.price_60_cents)}` : "Falta informar os preços";
  if (s.modelo === "dia") {
    const avulsos = s.planos.filter(p => p.package_days == null), pacotes = s.planos.length - avulsos.length;
    if (!avulsos.length) return "Falta informar o preço do dia";
    return [...avulsos.map(p => `${p.period === "dia" ? "Dia inteiro" : "Meio período"} ${reais(p.price_cents)}`),
      ...(pacotes ? [pacotes === 1 ? "1 pacote" : `${pacotes} pacotes`] : [])].join(" · ");
  }
  const diarias = PORTES_HOTEL.map(p => s.tarifas[p.chave]).filter((v): v is number => typeof v === "number");
  if (diarias.length < PORTES_HOTEL.length) return "Falta informar a diária dos três portes";
  const min = Math.min(...diarias), max = Math.max(...diarias), extras = s.extras.filter(x => x.active !== false).length;
  return [min === max ? `Diária ${reais(min)}` : `Diária de ${reais(min)} a ${reais(max)}`, ...(extras ? [extras === 1 ? "1 extra" : `${extras} extras`] : [])].join(" · ");
}
/** Quantos pets cabem, na unidade do tipo. */
export function resumoDasVagas(s: Servico): string {
  if (s.modelo === "passeio") return s.passeio ? `${s.passeio.max_pets} por passeio` : "—";
  return `${s.capacity} ${s.modelo === "horario" ? "por horário" : s.modelo === "dia" ? "por dia" : "por noite"}`;
}
