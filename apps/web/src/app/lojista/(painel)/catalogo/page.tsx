"use client";
import Link from "next/link";
import { useState } from "react";
import { Produtos } from "@/components/lojista/catalogo/Produtos";
import { Servicos } from "@/components/lojista/catalogo/Servicos";
import { useLojaPainel } from "@/components/lojista/PainelLojista";
import { Abas, Cabecalho, Vazio } from "@/components/lojista/ui";

type Aba = "produtos" | "servicos";
const ESTILO_LINK = "rounded-full bg-tinta px-6 py-3 text-sm font-bold text-white hover:bg-tinta/90";

export default function Catalogo() {
  const { loja, recursos } = useLojaPainel();
  const [aba, setAba] = useState<Aba>("produtos");

  if (!loja) return <>
    <Cabecalho sobre="Catálogo" titulo="Produtos e serviços" />
    <Vazio titulo="Cadastre sua loja primeiro" texto="O catálogo fica dentro de uma loja. Depois de cadastrar a sua, os produtos e os serviços aparecem aqui.">
      <Link href="/lojista/lojas/nova" className={ESTILO_LINK}>Cadastrar loja</Link>
    </Vazio>
  </>;

  const abas: { valor: Aba; nome: string }[] = [
    ...(recursos.produtos ? [{ valor: "produtos" as const, nome: "Produtos" }] : []),
    ...(recursos.servicos ? [{ valor: "servicos" as const, nome: "Serviços" }] : []),
  ];
  if (!abas.length) return <>
    <Cabecalho sobre="Catálogo" titulo="Produtos e serviços" />
    <Vazio titulo="Esta loja ainda não tem catálogo" texto="Escolha nas configurações se a loja vende produtos, oferece serviços ou os dois. O catálogo aparece aqui em seguida.">
      <Link href="/lojista/configuracoes" className={ESTILO_LINK}>Abrir configurações da loja</Link>
    </Vazio>
  </>;

  // A aba guardada pode não existir na loja escolhida agora (troca de loja no seletor).
  const atual = abas.some(a => a.valor === aba) ? aba : abas[0].valor;
  const gestao = loja.role === "owner" || loja.role === "manager";
  return <>
    <Cabecalho sobre="Catálogo" titulo={abas.length > 1 ? "Produtos e serviços" : abas[0].nome} />
    {abas.length > 1 ? <Abas rotulo="Partes do catálogo" opcoes={abas} valor={atual} aoMudar={setAba} /> : null}
    {/* A chave troca com a loja: lista, busca e formulário aberto não passam de uma loja para outra. */}
    {atual === "produtos"
      ? <Produtos key={loja.id} lojaId={loja.id} gestao={gestao} />
      : <Servicos key={loja.id} lojaId={loja.id} gestao={gestao} clinica={loja.kind === "clinica"} modelos={recursos.modelosServico} />}
  </>;
}
