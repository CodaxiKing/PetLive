/** Formatos de dinheiro e de data das telas financeiras do painel. Os valores vêm em centavos. */
export function reais(centavos: number | null | undefined, inteiro = false): string {
  return ((centavos ?? 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: inteiro ? 0 : 2 });
}

export const PERIODOS = [
  { dias: 7, rotulo: "7 dias" },
  { dias: 30, rotulo: "30 dias" },
  { dias: 90, rotulo: "90 dias" },
  { dias: 365, rotulo: "12 meses" },
];

export const LOJAS: Record<string, string> = { asaas: "Asaas", google_play: "Google Play", app_store: "App Store" };

export type Passo = "day" | "week" | "month";

/** Rótulo curto do eixo e longo da dica, conforme o tamanho de cada barra. */
export function rotuloDoDia(dia: string, passo: Passo): { curto: string; longo: string } {
  const data = new Date(`${dia}T12:00:00`);
  if (passo === "month") {
    return {
      curto: data.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
      longo: data.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }),
    };
  }
  const curto = data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return { curto, longo: passo === "week" ? `Semana de ${curto}` : data.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" }) };
}

export type Monitor = {
  dias: number;
  passo: Passo;
  gerado_em: string;
  agora: {
    ativas: { n: number; mensal: number };
    em_teste: { n: number; mensal: number };
    falhou: { n: number; mensal: number };
    cancelando: { n: number; mensal: number };
    anuais: number;
    renovam_7d: { n: number; valor: number };
    testes_acabam_7d: number;
    saem_7d: { n: number; mensal: number };
    sem_aviso: number;
  };
  compras_de_teste: number;
  periodo: { recebido: number; pagamentos: number; estornado: number; estornos: number; liquido: number; sem_comissao: number };
  anterior: { recebido: number };
  movimento: {
    entraram: number;
    entrou_mensal: number;
    sairam: number;
    saiu_mensal: number;
    testes: number;
    testes_sem_compra: number;
    cancelaram: number;
    falharam: number;
    recuperaram: number;
  };
  serie: { dia: string; recebido: number; estornado: number; entraram: number; sairam: number }[];
  pix_lojas: { pago: number; pagos: number; aberto: number; abertos: number; perdidos: number; devolver: number; a_devolver: number; devolvido: number };
};

/** Baixa um CSV que o Excel em português abre certo (ponto e vírgula, vírgula decimal). */
export function baixarCsv(nome: string, linhas: (string | number)[][]) {
  const campo = (v: string | number) => {
    const texto = typeof v === "number" ? String(v).replace(".", ",") : v;
    // Texto que começa como fórmula não pode rodar na planilha.
    return `"${(typeof v === "string" && /^[=+\-@\t]/.test(texto) ? `'${texto}` : texto).replace(/"/g, '""')}"`;
  };
  const csv = "\uFEFF" + linhas.map((l) => l.map(campo).join(";")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${nome}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
