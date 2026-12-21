"use client";
// Cadastro e edição de serviço (dono e gerente). Cada tipo tem os seus campos;
// o tipo é escolhido antes de abrir e não muda. Na edição vai só o que mudou.
import { useState } from "react";
import { centavos, DIAS_SEMANA, inteiro, reais } from "@/lib/lojista/formato";
import { MODELOS_SERVICO, type ModeloServico } from "@/lib/lojista/modelo";
import { mensagemDoErro, salvarServico, type Servico } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";
import { AreaTexto, Aviso, Botao, Campo, Chave, Entrada, Janela, Selecao } from "../ui";
import { EXTRAS_MAX, formDoServico, lerServico, PLANOS_MAX, PORTES_HOTEL, soMudancas, TIPOS_CLINICOS, type Erros, type FormServico as Form, type LinhaExtra, type LinhaPacote } from "./regras";

type Por = <K extends keyof Form>(campo: K, valor: Form[K]) => void;
type Secao = { f: Form; por: Por; erros: Erros };
const proximaChave = (linhas: { chave: number }[]) => Math.max(0, ...linhas.map(l => l.chave)) + 1;

export function FormServico({ lojaId, modelo, servico, clinica, aoFechar, aoSalvar }: {
  lojaId: string; modelo: ModeloServico; servico: Servico | null; clinica: boolean; aoFechar: () => void; aoSalvar: () => void;
}) {
  const [f, setF] = useState<Form>(() => formDoServico(servico, modelo));
  const [erros, setErros] = useState<Erros>({});
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const por: Por = (campo, valor) => setF(a => ({ ...a, [campo]: valor }));

  async function salvar() {
    if (ocupado) return;
    const lido = lerServico(modelo, f, clinica);
    if (lido.erros) { setErros(lido.erros); setErro("Confira os campos marcados em vermelho."); return; }
    setErros({}); setErro(null);
    // Serviço novo leva o tipo. Na edição, cadastro antigo incompleto não tem "antes" válido e vai inteiro.
    const campos = servico ? soMudancas(lerServico(modelo, formDoServico(servico, modelo), clinica).campos, lido.campos) : { ...lido.campos, modelo };
    if (!Object.keys(campos).length) { aoFechar(); return; }
    setOcupado(true);
    try { await salvarServico(supabaseLojista(), lojaId, servico?.id ?? null, campos); aoSalvar(); }
    catch (e) { setErro(mensagemDoErro(e)); setOcupado(false); }
  }

  const secao: Secao = { f, por, erros };
  return <Janela titulo={servico ? "Editar serviço" : "Novo serviço"} aoFechar={() => { if (!ocupado) aoFechar(); }}>
    <form className="flex flex-col gap-5" noValidate onSubmit={e => { e.preventDefault(); void salvar(); }}>
      <p className="rounded-2xl bg-suave px-4 py-3 text-sm text-cinza"><span className="font-bold text-tinta">{MODELOS_SERVICO[modelo].nome}.</span> {MODELOS_SERVICO[modelo].descricao} O tipo não muda depois de criado.</p>
      <fieldset disabled={ocupado} className="flex flex-col gap-5">
        <Campo rotulo="Nome" erro={erros.name}><Entrada autoFocus value={f.name} maxLength={120} onChange={e => por("name", e.target.value)} /></Campo>
        <Campo rotulo="Descrição (opcional)" erro={erros.description}><AreaTexto value={f.description} maxLength={1000} onChange={e => por("description", e.target.value)} /></Campo>
        {modelo === "horario" ? <PorHorario {...secao} clinica={clinica} /> : modelo === "passeio" ? <Passeio {...secao} /> : modelo === "dia" ? <Creche {...secao} /> : <Hospedagem {...secao} />}
      </fieldset>
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" disabled={ocupado}>{ocupado ? "Salvando…" : servico ? "Salvar mudanças" : "Cadastrar serviço"}</Botao>
        <Botao variante="claro" disabled={ocupado} onClick={aoFechar}>Cancelar</Botao>
      </div>
    </form>
  </Janela>;
}

function Digitado({ rotulo, ajuda, erro, valor, aoMudar, dinheiro, exemplo }: { rotulo: string; ajuda?: string; erro?: string; valor: string; aoMudar: (v: string) => void; dinheiro?: boolean; exemplo?: string }) {
  return <Campo rotulo={rotulo} ajuda={ajuda} erro={erro}>
    <Entrada inputMode={dinheiro ? "decimal" : "numeric"} placeholder={exemplo ?? (dinheiro ? "0,00" : undefined)} value={valor} onChange={e => aoMudar(e.target.value)} />
  </Campo>;
}
function Hora({ rotulo, ajuda, erro, valor, aoMudar }: { rotulo: string; ajuda?: string; erro?: string; valor: string; aoMudar: (v: string) => void }) {
  return <Campo rotulo={rotulo} ajuda={ajuda} erro={erro}><Entrada type="time" value={valor} onChange={e => aoMudar(e.target.value)} /></Campo>;
}
function ErroDaLista({ texto }: { texto?: string }) {
  return texto ? <p role="alert" className="text-xs font-medium text-perigo">{texto}</p> : null;
}

function PorHorario({ f, por, erros, clinica }: Secao & { clinica: boolean }) {
  return <>
    <div className="grid gap-4 sm:grid-cols-2">
      <Digitado rotulo="Duração (minutos)" exemplo="60" valor={f.duracao} aoMudar={v => por("duracao", v)} erro={erros.duracao} />
      <Digitado dinheiro rotulo="Preço (R$)" valor={f.preco} aoMudar={v => por("preco", v)} erro={erros.preco} />
      <Digitado rotulo="Pets ao mesmo tempo" ajuda="Quantos pets você atende no mesmo horário." valor={f.capacidade} aoMudar={v => por("capacidade", v)} erro={erros.capacidade} />
      <Digitado rotulo="Intervalo entre atendimentos (minutos)" ajuda="Tempo de limpeza ou preparo depois de cada atendimento. Use 0 se não precisa." valor={f.intervalo} aoMudar={v => por("intervalo", v)} erro={erros.intervalo} />
    </div>
    <p className="text-xs text-cinza">O tutor escolhe entre os horários livres dentro do funcionamento da loja. Eles saem um depois do outro, somando a duração e o intervalo, e o último precisa terminar antes de a loja fechar.</p>
    {clinica ? <Campo rotulo="Tipo de atendimento clínico" ajuda="Consulta, vacina e retorno entram no histórico de saúde do pet. Para os outros serviços, deixe sem tipo.">
      <Selecao value={f.tipo_clinico} onChange={e => por("tipo_clinico", e.target.value as Form["tipo_clinico"])}>
        <option value="">Sem tipo clínico</option>
        {(Object.keys(TIPOS_CLINICOS) as (keyof typeof TIPOS_CLINICOS)[]).map(t => <option key={t} value={t}>{TIPOS_CLINICOS[t]}</option>)}
      </Selecao>
    </Campo> : null}
    <Chave rotulo="Exige vacinas em dia" ajuda="Fica marcado no serviço como exigência. A conferência da carteirinha é com você, na chegada do pet." marcado={f.requires_vaccines} aoMudar={v => por("requires_vaccines", v)} />
  </>;
}

function Passeio({ f, por, erros }: Secao) {
  return <>
    <div className="grid gap-4 sm:grid-cols-2">
      <Digitado dinheiro rotulo="Preço do passeio de 30 minutos (R$)" valor={f.preco30} aoMudar={v => por("preco30", v)} erro={erros.preco30} />
      <Digitado dinheiro rotulo="Preço do passeio de 60 minutos (R$)" valor={f.preco60} aoMudar={v => por("preco60", v)} erro={erros.preco60} />
      <Campo rotulo="Distância que você atende (km)" ajuda="Contada em linha reta entre o endereço da loja e o endereço onde o pet é buscado. Fora dela, o tutor não consegue reservar." erro={erros.raio}>
        <Entrada inputMode="decimal" placeholder="3" value={f.raio} onChange={e => por("raio", e.target.value)} />
      </Campo>
      <Digitado rotulo="Pets por passeio" ajuda="Quantos pets você leva no mesmo horário, de 1 a 8." valor={f.max_pets} aoMudar={v => por("max_pets", v)} erro={erros.max_pets} />
    </div>
    <fieldset>
      <legend className="text-sm font-semibold">Dias em que você passeia</legend>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
        {DIAS_SEMANA.map((nome, dia) => <label key={nome} className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={f.dias.includes(dia)} onChange={e => por("dias", e.target.checked ? [...f.dias, dia] : f.dias.filter(d => d !== dia))} className="size-5 accent-azul-escuro" />{nome}
        </label>)}
      </div>
      <div className="mt-1.5"><ErroDaLista texto={erros.dias} /></div>
    </fieldset>
    <div className="grid gap-4 sm:grid-cols-2">
      <Hora rotulo="Primeiro passeio começa às" valor={f.inicio} aoMudar={v => por("inicio", v)} erro={erros.inicio} />
      <Hora rotulo="Último passeio termina até" valor={f.fim} aoMudar={v => por("fim", v)} erro={erros.fim} />
    </div>
    <p className="text-xs text-cinza">O tutor escolhe um horário de 30 em 30 minutos dentro desse período, com pelo menos 1 hora de antecedência. Valem os dias e as horas daqui, não o horário de funcionamento da loja. As folgas marcadas na agenda bloqueiam os passeios.</p>
  </>;
}

function Estadia({ f, por, erros, vagas, ajudaVagas, entrada, ajudaEntrada, saida, ajudaSaida, ajudaVacinas }: Secao & {
  vagas: string; ajudaVagas: string; entrada: string; ajudaEntrada: string; saida: string; ajudaSaida: string; ajudaVacinas: string;
}) {
  return <>
    <div className="grid gap-4 sm:grid-cols-3">
      <Digitado rotulo={vagas} ajuda={ajudaVagas} valor={f.capacidade} aoMudar={v => por("capacidade", v)} erro={erros.capacidade} />
      <Hora rotulo={entrada} ajuda={ajudaEntrada} valor={f.entrada_ate} aoMudar={v => por("entrada_ate", v)} erro={erros.entrada_ate} />
      <Hora rotulo={saida} ajuda={ajudaSaida} valor={f.retirada_desde} aoMudar={v => por("retirada_desde", v)} erro={erros.retirada_desde} />
    </div>
    <Chave rotulo="Exige vacinas em dia" ajuda={ajudaVacinas} marcado={f.requires_vaccines} aoMudar={v => por("requires_vaccines", v)} />
  </>;
}

/** Quanto o pacote economiza em relação aos dias avulsos, para o lojista conferir o que digitou. */
function contaDoPacote(p: LinhaPacote, f: Form): string | undefined {
  const dias = inteiro(p.dias, 2, 31), valor = centavos(p.preco), base = centavos(p.period === "dia" ? f.preco_dia : f.preco_meio);
  if (dias === null || !valor || !base) return undefined;
  const avulso = dias * base;
  return valor < avulso ? `${dias} dias avulsos saem por ${reais(avulso)}. O tutor economiza ${reais(avulso - valor)}.`
    : `Atenção: ${dias} dias avulsos saem por ${reais(avulso)}. Este pacote não dá desconto.`;
}

function Creche({ f, por, erros }: Secao) {
  const mudar = (chave: number, parte: Partial<LinhaPacote>) => por("pacotes", f.pacotes.map(p => p.chave === chave ? { ...p, ...parte } : p));
  const cheio = 1 + (f.preco_meio.trim() ? 1 : 0) + f.pacotes.length >= PLANOS_MAX;
  return <>
    <Estadia f={f} por={por} erros={erros} vagas="Vagas por dia" ajudaVagas="Meio período também ocupa uma vaga do dia."
      entrada="Entrada até (opcional)" ajudaEntrada="Hora limite para deixar o pet." saida="Retirada a partir de (opcional)" ajudaSaida="Hora em que o tutor já pode buscar."
      ajudaVacinas="Fica marcado no serviço como exigência. A conferência da carteirinha é com você, na chegada do pet." />
    <div className="grid gap-4 sm:grid-cols-2">
      <Digitado dinheiro rotulo="Preço do dia inteiro (R$)" valor={f.preco_dia} aoMudar={v => por("preco_dia", v)} erro={erros.preco_dia} />
      <Digitado dinheiro rotulo="Preço do meio período (R$, opcional)" ajuda="Deixe vazio se você não oferece meio período." valor={f.preco_meio} aoMudar={v => por("preco_meio", v)} erro={erros.preco_meio} />
    </div>
    <p className="text-xs text-cinza">O tutor escolhe os dias, a partir de amanhã, entre os dias da semana em que a loja abre. Cada dia custa o preço acima, a não ser que ele use um pacote.</p>
    <div className="flex flex-col gap-3">
      <div><h3 className="text-sm font-bold">Pacotes</h3><p className="mt-1 text-xs text-cinza">Um preço fechado para um número certo de dias. Vale quando o tutor reserva exatamente esse número de dias, no mesmo pedido.</p></div>
      {f.pacotes.map(p => <div key={p.chave} className="grid items-start gap-3 rounded-2xl bg-suave p-4 sm:grid-cols-[1fr_6rem_1fr_auto]">
        <Campo rotulo="Período" erro={erros[`pacote:${p.chave}:period`]}>
          <Selecao value={p.period} onChange={e => mudar(p.chave, { period: e.target.value as LinhaPacote["period"] })}><option value="dia">Dia inteiro</option><option value="meio">Meio período</option></Selecao>
        </Campo>
        <Digitado rotulo="Dias" exemplo="5" valor={p.dias} aoMudar={v => mudar(p.chave, { dias: v })} erro={erros[`pacote:${p.chave}:dias`]} />
        <Digitado dinheiro rotulo="Preço do pacote (R$)" ajuda={contaDoPacote(p, f)} valor={p.preco} aoMudar={v => mudar(p.chave, { preco: v })} erro={erros[`pacote:${p.chave}:preco`]} />
        <Botao variante="perigo" pequeno className="sm:mt-7" onClick={() => por("pacotes", f.pacotes.filter(x => x.chave !== p.chave))}>Remover</Botao>
      </div>)}
      <ErroDaLista texto={erros.pacotes} />
      <div><Botao variante="claro" pequeno disabled={cheio} onClick={() => por("pacotes", [...f.pacotes, { chave: proximaChave(f.pacotes), period: "dia", dias: "", preco: "" }])}>Adicionar pacote</Botao></div>
    </div>
  </>;
}

function Hospedagem({ f, por, erros }: Secao) {
  const mudar = (chave: number, parte: Partial<LinhaExtra>) => por("extras", f.extras.map(x => x.chave === chave ? { ...x, ...parte } : x));
  return <>
    <Estadia f={f} por={por} erros={erros} vagas="Vagas por noite" ajudaVagas="Quantos pets você hospeda na mesma noite."
      entrada="Check-in até (opcional)" ajudaEntrada="Hora limite de chegada no primeiro dia." saida="Check-out a partir de (opcional)" ajudaSaida="Hora em que o tutor já pode buscar no último dia."
      ajudaVacinas="O app só aceita a reserva de pet com as vacinas em dia na carteirinha." />
    <div className="flex flex-col gap-3">
      <div><h3 className="text-sm font-bold">Diária por porte</h3><p className="mt-1 text-xs text-cinza">O porte vem do peso do pet no app. Pet sem peso cadastrado conta como pequeno. O total é a diária vezes o número de noites.</p></div>
      <div className="grid gap-4 sm:grid-cols-3">
        {PORTES_HOTEL.map(p => <Digitado key={p.chave} dinheiro rotulo={`${p.nome} (R$)`} valor={f.tarifas[p.chave]} aoMudar={v => por("tarifas", { ...f.tarifas, [p.chave]: v })} erro={erros[`tarifa:${p.chave}`]} />)}
      </div>
    </div>
    <div className="flex flex-col gap-3">
      <div><h3 className="text-sm font-bold">Extras</h3><p className="mt-1 text-xs text-cinza">O que o tutor pode somar à reserva, como banho na saída ou passeio diário.</p></div>
      {f.extras.map(x => <div key={x.chave} className="grid items-start gap-3 rounded-2xl bg-suave p-4 sm:grid-cols-[1fr_8rem_1fr_auto]">
        <Campo rotulo="Nome do extra" erro={erros[`extra:${x.chave}:nome`]}><Entrada value={x.nome} maxLength={60} onChange={e => mudar(x.chave, { nome: e.target.value })} /></Campo>
        <Digitado dinheiro rotulo="Preço (R$)" valor={x.preco} aoMudar={v => mudar(x.chave, { preco: v })} erro={erros[`extra:${x.chave}:preco`]} />
        <Campo rotulo="Cobrança">
          <Selecao value={x.por_dia ? "dia" : "vez"} onChange={e => mudar(x.chave, { por_dia: e.target.value === "dia" })}><option value="vez">Uma vez por reserva</option><option value="dia">Por diária</option></Selecao>
        </Campo>
        <Botao variante="perigo" pequeno className="sm:mt-7" onClick={() => por("extras", f.extras.filter(e => e.chave !== x.chave))}>Remover</Botao>
      </div>)}
      <ErroDaLista texto={erros.extras} />
      <div><Botao variante="claro" pequeno disabled={f.extras.length >= EXTRAS_MAX} onClick={() => por("extras", [...f.extras, { chave: proximaChave(f.extras), nome: "", preco: "", por_dia: false }])}>Adicionar extra</Botao></div>
    </div>
  </>;
}
