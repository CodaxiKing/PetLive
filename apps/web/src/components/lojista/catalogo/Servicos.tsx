"use client";
// Serviços da loja: lista com o resumo de cada tipo, liga e desliga, e o
// cadastro (dono e gerente). A equipe só consulta.
import { useEffect, useState } from "react";
import { MODELOS_SERVICO, type ModeloServico } from "@/lib/lojista/modelo";
import { listarServicos, mensagemDoErro, salvarServico, type Servico } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";
import { Aviso, Botao, Carregando, Cartao, Chave, ErroDeCarga, Etiqueta, Janela, Vazio } from "../ui";
import { FormServico } from "./FormServico";
import { resumoDasVagas, resumoDoPreco, TIPOS_CLINICOS } from "./regras";

type Carga = { tipo: "carregando" } | { tipo: "erro"; mensagem: string } | { tipo: "pronto"; itens: Servico[] };
type JanelaAberta = { tipo: "escolher" } | { tipo: "form"; modelo: ModeloServico; servico: Servico | null };

export function Servicos({ lojaId, gestao, clinica, modelos }: { lojaId: string; gestao: boolean; clinica: boolean; modelos: ModeloServico[] }) {
  const [carga, setCarga] = useState<Carga>({ tipo: "carregando" });
  const [tentativa, setTentativa] = useState(0);
  const [janela, setJanela] = useState<JanelaAberta | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  /** Serviço com o liga e desliga em andamento, e a recusa do servidor, se houve. */
  const [trocando, setTrocando] = useState<string | null>(null);
  const [recusa, setRecusa] = useState<{ id: string; mensagem: string } | null>(null);

  useEffect(() => {
    let vivo = true;
    async function carregar() {
      try {
        const itens = await listarServicos(supabaseLojista(), lojaId);
        if (vivo) setCarga({ tipo: "pronto", itens });
      } catch (e) {
        if (vivo) setCarga({ tipo: "erro", mensagem: mensagemDoErro(e, "Não foi possível carregar os serviços. Confira a conexão e tente de novo.") });
      }
    }
    void carregar();
    return () => { vivo = false; };
  }, [lojaId, tentativa]);

  if (carga.tipo === "carregando") return <Carregando texto="Carregando os serviços…" />;
  if (carga.tipo === "erro") return <ErroDeCarga mensagem={carga.mensagem} aoTentar={() => { setCarga({ tipo: "carregando" }); setTentativa(n => n + 1); }} />;

  const itens = carga.itens;
  // Loja de serviços sempre pode criar o tipo por horário.
  const tipos: ModeloServico[] = modelos.length ? modelos : ["horario"];
  function novo() {
    setAviso(null); setRecusa(null);
    setJanela(tipos.length === 1 ? { tipo: "form", modelo: tipos[0], servico: null } : { tipo: "escolher" });
  }
  async function ligar(s: Servico, ativo: boolean) {
    if (trocando) return;
    setTrocando(s.id); setRecusa(null); setAviso(null);
    try {
      await salvarServico(supabaseLojista(), lojaId, s.id, { active: ativo });
      setCarga(c => c.tipo === "pronto" ? { tipo: "pronto", itens: c.itens.map(x => x.id === s.id ? { ...x, active: ativo } : x) } : c);
    } catch (e) { setRecusa({ id: s.id, mensagem: mensagemDoErro(e) }); }
    finally { setTrocando(null); }
  }
  function salvou(criado: boolean) {
    setJanela(null); setAviso(criado ? "Serviço cadastrado." : "Serviço atualizado.");
    setTentativa(n => n + 1);
  }
  const novoServico = gestao ? <Botao onClick={novo}>Novo serviço</Botao> : null;

  return <>
    {aviso ? <div className="mb-4"><Aviso tipo="ok">{aviso}</Aviso></div> : null}
    {!itens.length ? <Vazio titulo="Nenhum serviço cadastrado"
      texto={gestao ? "Cadastre o primeiro serviço para os tutores reservarem pelo app." : "Quando o responsável ou o gerente cadastrar serviços, eles aparecem aqui."}>{novoServico}</Vazio>
      : <Cartao titulo="Serviços" descricao="Serviço desligado não aparece para os tutores. As reservas já feitas continuam na agenda." acao={novoServico}>
        <ul className="divide-y divide-borda">
          {itens.map(s => <li key={s.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
            <div className="min-w-0 flex-1 basis-64">
              <p className="break-words font-bold">{s.name}</p>
              <p className="mt-0.5 text-sm text-cinza">{MODELOS_SERVICO[s.modelo].nome}{s.tipo_clinico ? ` · ${TIPOS_CLINICOS[s.tipo_clinico]}` : ""}</p>
              <p className="mt-1 text-sm">{resumoDoPreco(s)}</p>
              {recusa?.id === s.id ? <p role="alert" className="mt-2 text-xs font-medium text-perigo">{recusa.mensagem}</p> : null}
            </div>
            <p className="w-32 text-sm text-cinza">{resumoDasVagas(s)}</p>
            <div className="w-32">
              {gestao ? <Chave rotulo={trocando === s.id ? "Salvando…" : s.active ? "Ativo" : "Desligado"} marcado={s.active} disabled={trocando !== null} aoMudar={v => void ligar(s, v)} />
                : <Etiqueta tipo={s.active ? "ok" : "neutro"}>{s.active ? "Ativo" : "Desligado"}</Etiqueta>}
            </div>
            {gestao ? <Botao variante="claro" pequeno onClick={() => { setAviso(null); setRecusa(null); setJanela({ tipo: "form", modelo: s.modelo, servico: s }); }}>Editar</Botao> : null}
          </li>)}
        </ul>
      </Cartao>}

    {janela?.tipo === "escolher" ? <Janela titulo="Que tipo de serviço?" aoFechar={() => setJanela(null)}>
      <p className="mb-4 text-sm text-cinza">O tipo define como o tutor reserva e não muda depois de criado.</p>
      <div className="flex flex-col gap-3">
        {tipos.map(m => <button key={m} type="button" onClick={() => setJanela({ tipo: "form", modelo: m, servico: null })}
          className="flex flex-col gap-1 rounded-[22px] border-2 border-borda bg-white p-5 text-left hover:border-azul-escuro hover:bg-azul-fundo">
          <span className="font-bold">{MODELOS_SERVICO[m].nome}</span><span className="text-sm text-cinza">{MODELOS_SERVICO[m].descricao}</span>
        </button>)}
      </div>
    </Janela> : null}
    {janela?.tipo === "form" ? <FormServico key={janela.servico?.id ?? `novo-${janela.modelo}`} lojaId={lojaId} modelo={janela.modelo} servico={janela.servico} clinica={clinica}
      aoFechar={() => setJanela(null)} aoSalvar={() => salvou(!janela.servico)} /> : null}
  </>;
}
