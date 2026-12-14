"use client";
import { useRef, useState } from "react";
import { dataHora } from "@/lib/lojista/formato";
import { ErroPainel, registrarDocumento, type DocumentoLoja } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";
import { Campo, Cartao, Entrada, Etiqueta, Selecao } from "../ui";
import { Rodape, useSalvar, type PropsSecao } from "./comum";

const TIPOS = {
  cnpj: "Cartão CNPJ", documento_responsavel: "Documento do responsável (RG ou CNH)", comprovante_endereco: "Comprovante de endereço",
  alvara: "Alvará de funcionamento", crmv: "Registro no CRMV", outro: "Outro documento",
} as const;
type Tipo = keyof typeof TIPOS;
const STATUS: Record<DocumentoLoja["status"], { nome: string; cor: "info" | "ok" | "erro" }> = {
  enviado: { nome: "Enviado, aguardando conferência", cor: "info" }, aceito: { nome: "Aceito", cor: "ok" }, recusado: { nome: "Recusado", cor: "erro" },
};
/** Os mesmos limites do bucket `lojas-docs`. */
const EXTENSAO: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" };
const TAMANHO_MAX = 10 * 1024 * 1024;

function problemaDoArquivo(arquivo: File): string | null {
  if (!Object.hasOwn(EXTENSAO, arquivo.type)) return "Envie uma foto em JPEG ou PNG, ou um arquivo PDF.";
  if (arquivo.size === 0) return "Este arquivo está vazio.";
  if (arquivo.size > TAMANHO_MAX) return "O arquivo tem mais de 10 MB. Envie um menor.";
  return null;
}

/** Só dono e gerente veem esta seção. */
export function Documentos({ painel, aoSalvar }: PropsSecao) {
  const [tipo, setTipo] = useState<Tipo>("cnpj");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erroArquivo, setErroArquivo] = useState<string | null>(null);
  const [vez, setVez] = useState(0);
  const salvar = useSalvar();
  // Arquivo que já subiu mas não foi registrado (falha no meio): na nova tentativa, só registra.
  const subido = useRef<{ arquivo: File; caminho: string } | null>(null);

  function escolher(novo: File | null) {
    setArquivo(novo); salvar.limpar();
    setErroArquivo(novo ? problemaDoArquivo(novo) : null);
  }

  async function enviar() {
    if (!arquivo) { setErroArquivo("Escolha o arquivo."); return; }
    const problema = problemaDoArquivo(arquivo);
    if (problema) { setErroArquivo(problema); return; }
    const certo = await salvar.executar(async () => {
      const cliente = supabaseLojista();
      let caminho = subido.current?.arquivo === arquivo ? subido.current.caminho : null;
      if (!caminho) {
        caminho = `${painel.loja.id}/${crypto.randomUUID()}.${EXTENSAO[arquivo.type]}`;
        const { error } = await cliente.storage.from("lojas-docs").upload(caminho, arquivo, { contentType: arquivo.type });
        if (error) throw new ErroPainel("Não foi possível enviar o arquivo. Confira a conexão e tente de novo.");
        subido.current = { arquivo, caminho };
      }
      await registrarDocumento(cliente, painel.loja.id, tipo, caminho);
      subido.current = null;
      await aoSalvar();
      return "Documento enviado. A equipe do PetLive vai conferir.";
    });
    if (certo) { setArquivo(null); setVez(n => n + 1); }
  }

  return <Cartao titulo="Documentos" descricao="Comprovam que a loja existe e quem responde por ela. São privados: só a equipe do PetLive vê, para conferir o cadastro.">
    {painel.documentos.length ? <ul className="flex flex-col gap-2">
      {painel.documentos.map(d => <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-suave px-4 py-3 text-sm">
        <span><span className="font-semibold">{Object.hasOwn(TIPOS, d.tipo) ? TIPOS[d.tipo as Tipo] : "Documento"}</span><span className="text-cinza"> · enviado em {dataHora(d.criado_em)}</span></span>
        <Etiqueta tipo={STATUS[d.status]?.cor ?? "neutro"}>{STATUS[d.status]?.nome ?? d.status}</Etiqueta>
      </li>)}
    </ul> : <p className="text-sm text-cinza">Nenhum documento enviado ainda. O cadastro precisa de pelo menos um para ir para análise.</p>}

    <div className="mt-5 border-t border-borda pt-5">
      <h3 className="text-sm font-bold">Enviar documento</h3>
      <fieldset disabled={salvar.ocupado} className="mt-3 grid gap-4 md:grid-cols-2">
        <Campo rotulo="Tipo de documento">
          <Selecao value={tipo} onChange={e => setTipo(e.target.value as Tipo)}>
            {(Object.keys(TIPOS) as Tipo[]).map(t => <option key={t} value={t}>{TIPOS[t]}</option>)}
          </Selecao>
        </Campo>
        <Campo rotulo="Arquivo" erro={erroArquivo} ajuda="JPEG, PNG ou PDF, com até 10 MB.">
          <Entrada key={vez} type="file" accept="image/jpeg,image/png,application/pdf" onChange={e => escolher(e.target.files?.[0] ?? null)} />
        </Campo>
      </fieldset>
      <Rodape salvar={salvar} aoSalvar={() => { void enviar(); }} podeEditar rotulo="Enviar documento" desligado={!arquivo || !!erroArquivo} />
    </div>
  </Cartao>;
}
