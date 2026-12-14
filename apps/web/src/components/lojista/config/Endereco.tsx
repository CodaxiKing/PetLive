"use client";
import { useState } from "react";
import { atualizarLoja } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";
import { Aviso, Botao, Campo, Cartao, Entrada } from "../ui";
import { Rodape, useSalvar, type PropsSecao } from "./comum";

type Ponto = { lat: number; lng: number };
const arredondar = (n: number) => Math.round(n * 1e6) / 1e6;
function pontoValido(lat: unknown, lng: unknown): Ponto | null {
  const a = Number(lat), o = Number(lng);
  if (lat == null || lng == null || lat === "" || lng === "" || !Number.isFinite(a) || !Number.isFinite(o) || Math.abs(a) > 90 || Math.abs(o) > 180) return null;
  return { lat: arredondar(a), lng: arredondar(o) };
}

/** Busca o endereço no Nominatim (OpenStreetMap). Vai só o texto do endereço, sem conta nem cookies. */
async function buscarNoMapa(texto: string): Promise<{ ponto: Ponto; nome: string | null } | null> {
  const controle = new AbortController();
  const prazo = setTimeout(() => controle.abort(), 12000);
  try {
    const resposta = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&accept-language=pt-BR&q=${encodeURIComponent(texto)}`,
      { signal: controle.signal, credentials: "omit", referrerPolicy: "strict-origin-when-cross-origin", headers: { Accept: "application/json" } });
    if (!resposta.ok) throw new Error("busca");
    const lista: unknown = await resposta.json();
    const primeiro: unknown = Array.isArray(lista) ? lista[0] : null;
    if (!primeiro || typeof primeiro !== "object") return null;
    const { lat, lon, display_name } = primeiro as { lat?: unknown; lon?: unknown; display_name?: unknown };
    const ponto = pontoValido(lat, lon);
    return ponto ? { ponto, nome: typeof display_name === "string" ? display_name.slice(0, 200) : null } : null;
  } finally { clearTimeout(prazo); }
}

export function Endereco({ painel, podeEditar, aoSalvar }: PropsSecao) {
  const { loja } = painel;
  const [endereco, setEndereco] = useState(loja.address ?? "");
  const [bairro, setBairro] = useState(loja.neighborhood ?? "");
  const [cidade, setCidade] = useState(loja.city ?? "");
  const [ponto, setPonto] = useState<Ponto | null>(() => pontoValido(loja.lat, loja.lng));
  const [salvo, setSalvo] = useState<Ponto | null>(() => pontoValido(loja.lat, loja.lng));
  const [buscando, setBuscando] = useState<"endereco" | "aparelho" | null>(null);
  const [recadoPonto, setRecadoPonto] = useState<{ tipo: "info" | "erro"; texto: string } | null>(null);
  const salvar = useSalvar();
  const pontoMudou = ponto?.lat !== salvo?.lat || ponto?.lng !== salvo?.lng;

  async function localizarPeloEndereco() {
    if (buscando) return;
    const texto = [endereco, bairro, cidade].map(t => t.trim()).filter(Boolean).join(", ");
    if (!endereco.trim() || !cidade.trim()) { setRecadoPonto({ tipo: "erro", texto: "Preencha o endereço e a cidade antes de localizar." }); return; }
    setBuscando("endereco"); setRecadoPonto(null);
    try {
      const achado = await buscarNoMapa(texto);
      if (!achado) setRecadoPonto({ tipo: "erro", texto: "Não achamos este endereço. Confira rua, número e cidade, ou use a sua localização estando na loja." });
      else { setPonto(achado.ponto); setRecadoPonto({ tipo: "info", texto: `Encontrado: ${achado.nome ?? "ponto no mapa"}. Confira em "Ver no mapa" e salve.` }); }
    } catch { setRecadoPonto({ tipo: "erro", texto: "A busca do endereço não respondeu. Tente de novo em instantes." }); }
    finally { setBuscando(null); }
  }

  function usarMinhaLocalizacao() {
    if (buscando) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) { setRecadoPonto({ tipo: "erro", texto: "Este navegador não informa a localização. Use a busca pelo endereço." }); return; }
    setBuscando("aparelho"); setRecadoPonto(null);
    navigator.geolocation.getCurrentPosition(
      pos => {
        const achado = pontoValido(pos.coords.latitude, pos.coords.longitude);
        if (achado) { setPonto(achado); setRecadoPonto({ tipo: "info", texto: `Localização recebida, com precisão de cerca de ${Math.round(pos.coords.accuracy)} m. Use só se você estiver na loja. Confira em "Ver no mapa" e salve.` }); }
        else setRecadoPonto({ tipo: "erro", texto: "A localização recebida não é válida. Tente de novo." });
        setBuscando(null);
      },
      erro => {
        setRecadoPonto({ tipo: "erro", texto: erro.code === erro.PERMISSION_DENIED ? "O navegador não tem permissão para ver a localização. Libere nas configurações do site ou use a busca pelo endereço."
          : erro.code === erro.TIMEOUT ? "A localização demorou demais. Tente de novo." : "Não foi possível obter a localização. Tente de novo ou use a busca pelo endereço." });
        setBuscando(null);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }

  async function gravar() {
    if (endereco.trim().length > 200 || bairro.trim().length > 80 || cidade.trim().length > 80) { salvar.falhar("Endereço, bairro ou cidade longo demais."); return; }
    await salvar.executar(async () => {
      await atualizarLoja(supabaseLojista(), loja.id, { address: endereco.trim(), neighborhood: bairro.trim(), city: cidade.trim(), lat: ponto?.lat ?? null, lng: ponto?.lng ?? null });
      setSalvo(ponto);
      await aoSalvar();
      return ponto ? "Endereço salvo." : "Endereço salvo, ainda sem o ponto no mapa.";
    });
  }

  return <Cartao titulo="Endereço" descricao="Onde a loja fica e o ponto dela no mapa. O ponto é usado para mostrar a loja perto do tutor e para calcular a área de entrega.">
    <fieldset disabled={!podeEditar || salvar.ocupado} className="grid gap-4 md:grid-cols-2">
      <Campo rotulo="Endereço" ajuda="Rua, número e complemento." className="md:col-span-2">
        <Entrada value={endereco} onChange={e => setEndereco(e.target.value)} maxLength={200} autoComplete="street-address" />
      </Campo>
      <Campo rotulo="Bairro"><Entrada value={bairro} onChange={e => setBairro(e.target.value)} maxLength={80} /></Campo>
      <Campo rotulo="Cidade" ajuda="Com o estado, se quiser: Campinas, SP."><Entrada value={cidade} onChange={e => setCidade(e.target.value)} maxLength={80} /></Campo>
    </fieldset>

    <div className="mt-5 rounded-[22px] bg-suave p-5">
      <h3 className="text-sm font-bold">Ponto no mapa</h3>
      {ponto ? <p className="mt-2 text-sm">
        Latitude {ponto.lat.toFixed(6)}, longitude {ponto.lng.toFixed(6)}{" "}
        <a href={`https://www.openstreetmap.org/?mlat=${ponto.lat}&mlon=${ponto.lng}#map=17/${ponto.lat}/${ponto.lng}`} target="_blank" rel="noopener noreferrer" className="font-bold text-azul-escuro underline">Ver no mapa</a>
        {pontoMudou ? <span className="ml-2 font-semibold text-amarelo-texto">Ainda não salvo.</span> : null}
      </p> : <p className="mt-2 text-sm text-cinza">A loja ainda não tem ponto no mapa. Sem ele o cadastro não pode ser enviado para análise.</p>}
      {podeEditar ? <div className="mt-3 flex flex-wrap gap-2">
        <Botao variante="claro" pequeno onClick={() => { void localizarPeloEndereco(); }} disabled={!!buscando || salvar.ocupado}>{buscando === "endereco" ? "Procurando…" : "Localizar pelo endereço"}</Botao>
        <Botao variante="claro" pequeno onClick={usarMinhaLocalizacao} disabled={!!buscando || salvar.ocupado}>{buscando === "aparelho" ? "Aguardando a localização…" : "Usar minha localização"}</Botao>      </div> : null}
      {recadoPonto ? <div className="mt-3"><Aviso tipo={recadoPonto.tipo}>{recadoPonto.texto}</Aviso></div> : null}
      <p className="mt-3 text-xs text-cinza">A busca pelo endereço usa o OpenStreetMap: só o texto do endereço digitado acima é enviado para lá.</p>
    </div>
    <Rodape salvar={salvar} aoSalvar={() => { void gravar(); }} podeEditar={podeEditar} />
  </Cartao>;
}
