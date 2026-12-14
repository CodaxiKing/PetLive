"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLojaPainel } from "@/components/lojista/PainelLojista";
import { documentoParcial } from "@/components/lojista/config/comum";
import { Aviso, Botao, Cabecalho, Campo, Cartao, Entrada, Selecao, Vazio } from "@/components/lojista/ui";
import { OFERECE_LOJA } from "@/lib/lojista/acesso";
import { soDigitos } from "@/lib/lojista/formato";
import { padraoDaLoja, RAMOS, ramosDoPorte, type Ramo } from "@/lib/lojista/modelo";
import { criarLoja, mensagemDoErro } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";

type Oferece = keyof typeof OFERECE_LOJA;

export default function NovaLoja() {
  const { conta, recursos, selecionar, atualizar } = useLojaPainel();
  const router = useRouter();
  const autonomo = conta.porte === "autonomo";
  // Quem trabalha por conta própria só cadastra tipos de serviço.
  const possiveis = ramosDoPorte(conta.porte ?? "unica");
  const daConta = conta.ramos.filter(r => possiveis.includes(r));
  const outros = possiveis.filter(r => !daConta.includes(r));
  const padrao = padraoDaLoja(conta);

  const [nome, setNome] = useState("");
  const [kind, setKind] = useState<Ramo>(possiveis.includes(padrao.kind) ? padrao.kind : possiveis[0]);
  const [oferece, setOferece] = useState<Oferece>(padrao.oferece);
  const [doc, setDoc] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erros, setErros] = useState<{ nome?: string; doc?: string }>({});

  if (!recursos.novaLoja) return <>
    <Cabecalho sobre="Minhas lojas" titulo="Cadastrar loja" />
    <Vazio titulo="Sua conta já tem todas as lojas que o modelo permite"
      texto={conta.porte === "rede" ? "O limite é de 5 lojas por conta. Se precisar de mais, fale com o suporte do PetLive."
        : "Seu modelo de negócio é de uma loja só. Para cadastrar outra, mude o modelo para mais de uma loja em Minha conta."}>
      <Link href="/lojista/conta" className="rounded-full bg-tinta px-6 py-3 text-sm font-bold text-white">Abrir Minha conta</Link>
    </Vazio>
  </>;

  function trocarTipo(novo: Ramo) {
    setKind(novo);
    // O tipo sugere o que a loja oferece; dá para mudar logo abaixo.
    if (!autonomo) setOferece(RAMOS[novo].oferece);
  }

  async function enviar() {
    if (ocupado) return;
    const novos: typeof erros = {};
    const nomeLimpo = nome.trim();
    if (nomeLimpo.length < 2) novos.nome = "Escreva o nome da loja, com pelo menos 2 letras.";
    if (doc.length !== 11 && doc.length !== 14) novos.doc = "Digite os 14 números do CNPJ ou os 11 do CPF.";
    setErros(novos); setErro(null);
    if (novos.nome || novos.doc) return;
    setOcupado(true);
    let id: string;
    try {
      id = await criarLoja(supabaseLojista(), { nome: nomeLimpo, kind, oferece: autonomo ? "servicos" : oferece, documento: doc, responsavel: responsavel.trim() });
    } catch (e) { setErro(mensagemDoErro(e)); setOcupado(false); return; }
    // A loja nova vira a escolhida; o painel relê as lojas e abre as configurações dela.
    selecionar(id); atualizar(); router.push("/lojista/configuracoes");
  }

  return <>
    <Cabecalho sobre="Minhas lojas" titulo="Cadastrar loja" />
    <Cartao titulo="Dados para começar" descricao="A loja nasce como rascunho. Depois você completa endereço, horários e documentos e envia para análise.">
      <form onSubmit={e => { e.preventDefault(); void enviar(); }} noValidate>
        <fieldset disabled={ocupado} className="grid gap-4 md:grid-cols-2">
          <Campo rotulo="Nome da loja" erro={erros.nome} ajuda="Como os tutores vão ver no app." className="md:col-span-2">
            <Entrada value={nome} onChange={e => setNome(e.target.value)} maxLength={80} autoComplete="organization" required />
          </Campo>
          <Campo rotulo="Tipo" ajuda={RAMOS[kind].descricao}>
            <Selecao value={kind} onChange={e => trocarTipo(e.target.value as Ramo)}>
              {daConta.length ? <optgroup label="Do seu negócio">{daConta.map(r => <option key={r} value={r}>{RAMOS[r].nome}</option>)}</optgroup> : null}
              {outros.length ? <optgroup label="Outros tipos">{outros.map(r => <option key={r} value={r}>{RAMOS[r].nome}</option>)}</optgroup> : null}
            </Selecao>
          </Campo>
          <Campo rotulo="O que a loja oferece" ajuda={autonomo ? "Quem trabalha por conta própria oferece só serviços." : "Define os menus do painel: produtos, serviços ou os dois."}>
            <Selecao value={autonomo ? "servicos" : oferece} onChange={e => setOferece(e.target.value as Oferece)} disabled={autonomo}>
              {(Object.keys(OFERECE_LOJA) as Oferece[]).map(o => <option key={o} value={o}>{OFERECE_LOJA[o]}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="CNPJ ou CPF" erro={erros.doc} ajuda="Só a equipe do PetLive vê. Não dá para mudar depois pelo painel.">
            <Entrada value={documentoParcial(doc)} onChange={e => setDoc(soDigitos(e.target.value))} inputMode="numeric" autoComplete="off" placeholder="00.000.000/0000-00" required />
          </Campo>
          <Campo rotulo="Nome do responsável" ajuda="Opcional. Quem responde pela loja.">
            <Entrada value={responsavel} onChange={e => setResponsavel(e.target.value)} maxLength={120} autoComplete="name" />
          </Campo>
        </fieldset>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Botao type="submit" disabled={ocupado}>{ocupado ? "Cadastrando…" : "Cadastrar loja"}</Botao>
          {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
        </div>
      </form>
    </Cartao>
  </>;
}
