"use client";
import { useState } from "react";
import { centavos, inteiro, textoDeCentavos } from "@/lib/lojista/formato";
import { atualizarLoja, type DadosLoja } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";
import { Aviso, Campo, Cartao, Chave, Entrada, Selecao } from "../ui";
import { Rodape, useSalvar, type PropsSecao } from "./comum";

export function Atendimento({ painel, podeEditar, aoSalvar }: PropsSecao) {
  const { loja } = painel;
  const [aberta, setAberta] = useState(loja.is_open);
  const [prazo, setPrazo] = useState(String(loja.response_deadline_min));
  const [auto, setAuto] = useState(loja.auto_confirm);
  const [cancelar, setCancelar] = useState(String(loja.cancel_until_min));
  const [erros, setErros] = useState<{ prazo?: string; cancelar?: string }>({});
  const salvar = useSalvar();

  async function gravar() {
    const p = inteiro(prazo, 5, 1440), c = inteiro(cancelar, 0, 10080);
    const novos: typeof erros = {};
    if (p === null) novos.prazo = "Use um número de 5 a 1440 minutos (24 horas).";
    if (c === null) novos.cancelar = "Use um número de 0 a 10080 minutos (7 dias).";
    setErros(novos);
    if (p === null || c === null) { salvar.falhar("Confira os campos marcados."); return; }
    await salvar.executar(async () => {
      await atualizarLoja(supabaseLojista(), loja.id, { is_open: aberta, response_deadline_min: p, auto_confirm: auto, cancel_until_min: c });
      await aoSalvar();
      return "Atendimento salvo.";
    });
  }

  return <Cartao titulo="Atendimento" descricao="Como a loja recebe e responde os pedidos e as reservas.">
    <fieldset disabled={!podeEditar || salvar.ocupado} className="grid gap-5 md:grid-cols-2">
      <Chave rotulo="Loja recebendo pedidos" marcado={aberta} aoMudar={setAberta} ajuda="Desligue para pausar a loja: ela para de receber pedidos e reservas até você ligar de novo." />
      <Chave rotulo="Confirmar sozinho" marcado={auto} aoMudar={setAuto} ajuda="Cada pedido ou reserva já entra como confirmado, sem alguém da equipe precisar aceitar." />
      <Campo rotulo="Prazo para responder (minutos)" erro={erros.prazo} ajuda="Tempo que a loja tem para aceitar ou recusar. Depois disso o pedido expira sozinho.">
        <Entrada value={prazo} onChange={e => setPrazo(e.target.value)} inputMode="numeric" />
      </Campo>
      <Campo rotulo="Cancelamento pelo tutor (minutos antes)" erro={erros.cancelar} ajuda="Até quantos minutos antes do horário marcado o tutor cancela sozinho um serviço confirmado. 120 são 2 horas.">
        <Entrada value={cancelar} onChange={e => setCancelar(e.target.value)} inputMode="numeric" />
      </Campo>
    </fieldset>
    <Rodape salvar={salvar} aoSalvar={() => { void gravar(); }} podeEditar={podeEditar} />
  </Cartao>;
}

const MODOS: Record<DadosLoja["delivery_mode"], string> = { fixa: "Taxa fixa", bairro: "Por bairro", distancia: "Por distância" };
/** "7,5" -> 7.5, com no máximo uma casa; fora de (0, 50], null. */
function raioKm(texto: string): number | null {
  const limpo = texto.trim().replace(",", ".");
  if (!/^\d{1,2}(\.\d)?$/.test(limpo)) return null;
  const n = Number(limpo);
  return n > 0 && n <= 50 ? n : null;
}
type ErrosEntrega = Partial<Record<"preparo" | "taxa" | "raio" | "minimo" | "gratis" | "eta", string>>;

/** Só para lojas que vendem produtos. */
export function Entrega({ painel, podeEditar, aoSalvar }: PropsSecao) {
  const { loja } = painel;
  const [retirada, setRetirada] = useState(loja.pickup_enabled);
  const [preparo, setPreparo] = useState(String(loja.pickup_prepare_min));
  const [entrega, setEntrega] = useState(loja.delivery_enabled);
  const [modo, setModo] = useState(loja.delivery_mode);
  const [taxa, setTaxa] = useState(textoDeCentavos(loja.delivery_fee_cents));
  const [raio, setRaio] = useState(String(loja.delivery_radius_km).replace(".", ","));
  const [minimo, setMinimo] = useState(textoDeCentavos(loja.delivery_min_order_cents));
  const [gratis, setGratis] = useState(textoDeCentavos(loja.delivery_free_over_cents));
  const [etaMin, setEtaMin] = useState(String(loja.delivery_eta_min));
  const [etaMax, setEtaMax] = useState(String(loja.delivery_eta_max));
  const [erros, setErros] = useState<ErrosEntrega>({});
  const salvar = useSalvar();
  const semCanal = !retirada && !entrega;
  const semPonto = loja.lat == null || loja.lng == null;

  async function gravar() {
    if (semCanal) { setErros({}); salvar.falhar("Deixe a retirada ou a entrega ligada. Quem vende produtos precisa de pelo menos uma das duas."); return; }
    const novos: ErrosEntrega = {};
    const campos: Parameters<typeof atualizarLoja>[2] = { pickup_enabled: retirada, delivery_enabled: entrega };
    // Só confere e envia os campos do canal que está ligado; os do desligado ficam como estavam.
    if (retirada) {
      const p = inteiro(preparo, 0, 1440);
      if (p === null) novos.preparo = "Use um número de 0 a 1440 minutos."; else campos.pickup_prepare_min = p;
    }
    if (entrega) {
      const t = centavos(taxa), r = raioKm(raio), m = centavos(minimo), g = gratis.trim() ? centavos(gratis) : null;
      const de = inteiro(etaMin, 0, 1440), ate = inteiro(etaMax, 0, 1440);
      if (t === null) novos.taxa = "Digite o valor assim: 8,00. Use 0 para entrega sem taxa.";
      if (r === null) novos.raio = "Use um número acima de 0 e até 50, com no máximo uma casa: 7,5.";
      if (m === null) novos.minimo = "Digite o valor assim: 30,00. Use 0 para não ter mínimo.";
      if (gratis.trim() && (g === null || g <= 0)) novos.gratis = "Digite um valor acima de zero ou deixe vazio.";
      if (de === null || ate === null) novos.eta = "Use minutos de 0 a 1440 nos dois campos.";
      else if (ate < de) novos.eta = "O tempo máximo não pode ser menor que o mínimo.";
      if (t !== null && r !== null && m !== null && de !== null && ate !== null && !novos.gratis && !novos.eta)
        Object.assign(campos, { delivery_mode: modo, delivery_fee_cents: t, delivery_radius_km: r, delivery_min_order_cents: m, delivery_free_over_cents: g, delivery_eta_min: de, delivery_eta_max: ate });
    }
    setErros(novos);
    if (Object.keys(novos).length) { salvar.falhar("Confira os campos marcados."); return; }
    await salvar.executar(async () => {
      await atualizarLoja(supabaseLojista(), loja.id, campos);
      await aoSalvar();
      return "Retirada e entrega salvas.";
    });
  }

  return <Cartao titulo="Retirada e entrega" descricao="Como o tutor recebe os produtos. Pelo menos uma das duas precisa ficar ligada.">
    <fieldset disabled={!podeEditar || salvar.ocupado} className="flex flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Chave rotulo="Retirada na loja" marcado={retirada} aoMudar={setRetirada} ajuda="O tutor pede pelo app e busca na loja." />
        {retirada ? <Campo rotulo="Tempo de preparo (minutos)" erro={erros.preparo} ajuda="Quanto tempo depois de confirmado o pedido fica pronto para retirar.">
          <Entrada value={preparo} onChange={e => setPreparo(e.target.value)} inputMode="numeric" />
        </Campo> : null}
      </div>
      <div className="flex flex-col gap-4 border-t border-borda pt-5">
        <Chave rotulo="Entrega" marcado={entrega} aoMudar={setEntrega} ajuda="A loja leva o pedido até o endereço do tutor, dentro do raio de entrega." />
        {entrega ? <>
          {semPonto ? <Aviso tipo="alerta">A loja ainda não tem ponto no mapa. Sem ele o app não consegue conferir a área de entrega. Marque o ponto em Endereço.</Aviso> : null}
          {modo !== "fixa" ? <Aviso tipo="alerta">Por enquanto o app só faz entrega com taxa fixa. Com a cobrança {modo === "bairro" ? "por bairro" : "por distância"} os tutores ainda não conseguem pedir entrega.</Aviso> : null}
          <div className="grid gap-4 md:grid-cols-2">
            <Campo rotulo="Como cobra a entrega" ajuda="Taxa fixa: o mesmo valor para qualquer endereço dentro do raio.">
              <Selecao value={modo} onChange={e => setModo(e.target.value as DadosLoja["delivery_mode"])}>
                {(Object.keys(MODOS) as DadosLoja["delivery_mode"][]).map(m => <option key={m} value={m}>{MODOS[m]}</option>)}
              </Selecao>
            </Campo>
            <Campo rotulo="Taxa de entrega (R$)" erro={erros.taxa}><Entrada value={taxa} onChange={e => setTaxa(e.target.value)} inputMode="decimal" placeholder="8,00" /></Campo>
            <Campo rotulo="Raio de entrega (km)" erro={erros.raio} ajuda="Distância máxima da loja até o endereço do tutor. Até 50 km.">
              <Entrada value={raio} onChange={e => setRaio(e.target.value)} inputMode="decimal" placeholder="5" />
            </Campo>
            <Campo rotulo="Pedido mínimo para entrega (R$)" erro={erros.minimo}><Entrada value={minimo} onChange={e => setMinimo(e.target.value)} inputMode="decimal" placeholder="0,00" /></Campo>
            <Campo rotulo="Entrega grátis acima de (R$)" erro={erros.gratis} ajuda="Opcional. Vazio quer dizer que não há entrega grátis.">
              <Entrada value={gratis} onChange={e => setGratis(e.target.value)} inputMode="decimal" placeholder="Sem entrega grátis" />
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Entrega em, no mínimo (min)" erro={erros.eta}><Entrada value={etaMin} onChange={e => setEtaMin(e.target.value)} inputMode="numeric" /></Campo>
              <Campo rotulo="No máximo (min)" ajuda="Tempo que o tutor vê no app."><Entrada value={etaMax} onChange={e => setEtaMax(e.target.value)} inputMode="numeric" /></Campo>
            </div>
          </div>
        </> : null}
      </div>
    </fieldset>
    {semCanal && podeEditar ? <div className="mt-5"><Aviso tipo="alerta">Retirada e entrega estão desligadas. Ligue pelo menos uma para poder salvar.</Aviso></div> : null}
    <Rodape salvar={salvar} aoSalvar={() => { void gravar(); }} podeEditar={podeEditar} desligado={semCanal} />
  </Cartao>;
}
