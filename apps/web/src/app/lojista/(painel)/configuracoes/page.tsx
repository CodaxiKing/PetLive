"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLojaPainel } from "@/components/lojista/PainelLojista";
import { Atendimento, Entrega } from "@/components/lojista/config/Atendimento";
import { Secao } from "@/components/lojista/config/comum";
import { Dados } from "@/components/lojista/config/Dados";
import { Documentos } from "@/components/lojista/config/Documentos";
import { Endereco } from "@/components/lojista/config/Endereco";
import { Folgas, Horarios } from "@/components/lojista/config/Horarios";
import { Emergencia, Situacao } from "@/components/lojista/config/Situacao";
import { Aviso, Cabecalho, Carregando, ErroDeCarga, Vazio } from "@/components/lojista/ui";
import { carregarPainel, mensagemDoErro, type Painel } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";

type Estado = { loja: string; painel: Painel } | { loja: string; erro: string };

export default function Configuracoes() {
  const { loja, conta, atualizar } = useLojaPainel();
  const lojaId = loja?.id ?? null;
  const [estado, setEstado] = useState<Estado | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!lojaId) return;
    let vivo = true;
    async function carregar(id: string) {
      try {
        const painel = await carregarPainel(supabaseLojista(), id);
        if (vivo) setEstado({ loja: id, painel });
      } catch (e) {
        if (vivo) setEstado({ loja: id, erro: mensagemDoErro(e, "Não foi possível carregar as configurações. Confira a conexão e tente de novo.") });
      }
    }
    void carregar(lojaId);
    return () => { vivo = false; };
  }, [lojaId, tentativa]);

  if (!lojaId) return <>
    <Cabecalho sobre="Configurações da loja" titulo="Nenhuma loja por aqui" />
    <Vazio titulo="Cadastre sua loja para configurar" texto="Esta conta ainda não tem loja. O cadastro leva poucos minutos e você completa o resto depois.">
      <Link href="/lojista/lojas/nova" className="rounded-full bg-tinta px-6 py-3 text-sm font-bold text-white">Cadastrar loja</Link>
    </Vazio>
  </>;

  // Resposta de outra loja (o seletor mudou) não vale: espera a da loja atual.
  const atual = estado?.loja === lojaId ? estado : null;
  const cabecalho = <Cabecalho sobre="Configurações da loja" titulo={loja?.name ?? "Sua loja"} />;
  if (!atual) return <>{cabecalho}<Carregando texto="Carregando as configurações…" /></>;
  if ("erro" in atual) return <>{cabecalho}<ErroDeCarga mensagem={atual.erro} aoTentar={() => { setEstado(null); setTentativa(n => n + 1); }} /></>;

  const { painel } = atual;
  const podeEditar = painel.papel !== "staff";
  /** Relê o painel sem esconder a tela, para o checklist e as listas acompanharem o que foi salvo. */
  async function reler() {
    try {
      const novo = await carregarPainel(supabaseLojista(), painel.loja.id);
      setEstado(a => a?.loja === novo.loja.id ? { loja: novo.loja.id, painel: novo } : a);
    } catch { /* o que foi salvo está salvo; a tela só fica com o checklist de antes até a próxima leitura */ }
  }
  const comum = { painel, podeEditar, aoSalvar: reler };

  // A chave com o id da loja recomeça os formulários quando a loja muda no seletor.
  return <>{cabecalho}<div key={painel.loja.id} className="flex flex-col gap-5">
    {podeEditar ? null : <Aviso>Você vê as configurações, mas só o responsável ou o gerente da loja podem mudar.</Aviso>}
    <Situacao painel={painel} aoEnviar={atualizar} />
    <Secao id="dados"><Dados {...comum} conta={conta} aoMudarMenus={atualizar} /></Secao>
    <Secao id="endereco"><Endereco {...comum} /></Secao>
    <Secao id="atendimento"><Atendimento {...comum} /></Secao>
    {painel.loja.oferece !== "servicos" ? <Secao id="entrega"><Entrega {...comum} /></Secao> : null}
    <Secao id="horarios"><Horarios {...comum} /></Secao>
    <Secao id="folgas"><Folgas {...comum} /></Secao>
    {podeEditar ? <Secao id="documentos"><Documentos {...comum} /></Secao> : null}
    {painel.loja.kind === "clinica" ? <Secao id="emergencia"><Emergencia painel={painel} podeEditar={podeEditar} /></Secao> : null}
  </div></>;
}
