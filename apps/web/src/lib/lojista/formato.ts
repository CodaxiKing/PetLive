// Formatação e leitura de valores digitados no painel do lojista. Sem dependências.

/** 15990 -> "R$ 159,90". */
export function reais(centavos: number | null | undefined): string {
  if (centavos == null || !Number.isFinite(centavos)) return "—";
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** "159,90", "R$ 1.234,5" ou "12" -> centavos. Texto que não é valor devolve null. */
export function centavos(texto: string): number | null {
  const limpo = texto.replace(/[R$\s]/g, "");
  if (!limpo || !/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(limpo)) return null;
  // Com vírgula, ou com pontos de três em três ("1.234"), o ponto é separador de milhar, como se escreve no Brasil.
  const milhar = limpo.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(limpo);
  const normal = milhar ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  const valor = Math.round(Number(normal) * 100);
  return Number.isSafeInteger(valor) && valor >= 0 && valor <= 100_000_000 ? valor : null;
}

/** 15990 -> "159,90", para preencher o campo de preço. */
export function textoDeCentavos(c: number | null | undefined): string {
  return c == null ? "" : (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
}

/** Número inteiro digitado, dentro de [min, max]; fora disso, null. */
export function inteiro(texto: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(texto.trim())) return null;
  const n = Number(texto.trim());
  return n >= min && n <= max ? n : null;
}

const FUSO = "America/Sao_Paulo";
/** Data e hora no fuso das lojas (o mesmo do servidor), qualquer que seja o do navegador. */
export function dataHora(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
export function hora(iso: string): string { return new Date(iso).toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" }); }
/** Dia (AAAA-MM-DD) em que o instante cai no fuso das lojas. */
export function diaLocal(iso: string | Date): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: FUSO });
}
/** Soma dias a um AAAA-MM-DD. */
export function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** "2027-01-18" -> "seg., 18/01". */
export function diaCurto(dia: string): string {
  return new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "UTC", weekday: "short", day: "2-digit", month: "2-digit" });
}
/** Quanto falta para o prazo: "em 12 min", "em 3 h", "vencido". */
export function prazo(iso: string | null | undefined, agora: number = Date.now()): string | null {
  if (!iso) return null;
  const min = Math.round((new Date(iso).getTime() - agora) / 60000);
  if (min <= 0) return "vencido";
  return min < 60 ? `em ${min} min` : min < 2880 ? `em ${Math.round(min / 60)} h` : `em ${Math.round(min / 1440)} dias`;
}

export const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;

/** Só os dígitos, limitado a 14 (CNPJ) — para o campo de documento. */
export function soDigitos(texto: string, max = 14): string { return texto.replace(/\D/g, "").slice(0, max); }
/** Mostra CPF ou CNPJ com a pontuação. */
export function documento(d: string | null | undefined): string {
  if (!d) return "—";
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return d;
}
