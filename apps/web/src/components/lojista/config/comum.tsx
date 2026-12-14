"use client";
// Peças comuns às seções de Configurações da loja.
import { useState, type ReactNode } from "react";
import { mensagemDoErro, type Painel } from "@/lib/lojista/painel";
import { Aviso, Botao } from "../ui";

/** O que toda seção recebe. `aoSalvar` relê o painel sem esconder a tela. */
export type PropsSecao = { painel: Painel; podeEditar: boolean; aoSalvar: () => Promise<void> };

type Recado = { tipo: "ok" | "erro"; texto: string };
/** Estado de um botão Salvar: ocupado, e o recado de sucesso ou erro ao lado dele. */
export function useSalvar() {
  const [ocupado, setOcupado] = useState(false);
  const [recado, setRecado] = useState<Recado | null>(null);
  /** Roda a ação; o que ela devolver (ou `ok`) vira o recado de sucesso. Devolve se deu certo. */
  async function executar(acao: () => Promise<string | void>, ok = "Salvo."): Promise<boolean> {
    if (ocupado) return false;
    setOcupado(true); setRecado(null);
    try { const texto = await acao(); setRecado({ tipo: "ok", texto: texto || ok }); return true; }
    catch (e) { setRecado({ tipo: "erro", texto: mensagemDoErro(e) }); return false; }
    finally { setOcupado(false); }
  }
  return { ocupado, recado, executar, falhar: (texto: string) => setRecado({ tipo: "erro", texto }), limpar: () => setRecado(null) };
}
export type Salvar = ReturnType<typeof useSalvar>;

/** Botão Salvar com o recado ao lado. Sem permissão de edição, não aparece. */
export function Rodape({ salvar, aoSalvar, podeEditar, rotulo = "Salvar", desligado, children }:
  { salvar: Salvar; aoSalvar: () => void; podeEditar: boolean; rotulo?: string; desligado?: boolean; children?: ReactNode }) {
  if (!podeEditar) return null;
  return <div className="mt-5 flex flex-wrap items-center gap-3">
    <Botao onClick={aoSalvar} disabled={salvar.ocupado || desligado}>{salvar.ocupado ? "Salvando…" : rotulo}</Botao>
    {children}
    {salvar.recado ? <Aviso tipo={salvar.recado.tipo}>{salvar.recado.texto}</Aviso> : null}
  </div>;
}

/** Âncora da seção, para os links do checklist. */
export function Secao({ id, children }: { id: string; children: ReactNode }) {
  return <div id={id} className="scroll-mt-6">{children}</div>;
}

/** "11912345678" -> "(11) 91234-5678". Incompleto, mostra o que der. */
export function telefone(digitos: string): string {
  const d = digitos.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  const resto = d.slice(2), corte = d.length > 10 ? 5 : 4;
  return `(${d.slice(0, 2)}) ${resto.length > corte ? `${resto.slice(0, corte)}-${resto.slice(corte)}` : resto}`;
}

/** CPF ou CNPJ com a pontuação enquanto a pessoa digita (só põe o separador quando há dígito depois dele). */
export function documentoParcial(digitos: string): string {
  const d = digitos.replace(/\D/g, "").slice(0, 14);
  const partes = d.length <= 11
    ? [[0, 3, ""], [3, 6, "."], [6, 9, "."], [9, 11, "-"]] as const
    : [[0, 2, ""], [2, 5, "."], [5, 8, "."], [8, 12, "/"], [12, 14, "-"]] as const;
  return partes.map(([de, ate, sep]) => d.length > de ? sep + d.slice(de, ate) : "").join("");
}
