"use client";

import { useCallback, useEffect, useState } from "react";
import { haQuanto, numero } from "@/components/admin/Painel";
import { publicarFotoLugar } from "@/lib/admin/fotoLugar";
import { rpcAdmin, supabaseAdmin } from "@/lib/admin/supabase";

type Foto = {
  id: string;
  user_id: string;
  caminho: string;
  status: "em_analise" | "aprovada";
  criado_em: string;
  lugar: string;
  categoria: string;
  endereco: string | null;
  lat: number;
  lng: number;
  autor: string | null;
  tem_foto: boolean;
};
type Dados = { em_analise: number; itens: Foto[] };

const MOTIVOS = ["Foto escura ou sem foco", "Não mostra o local", "Aparecem pessoas", "Foto de outro lugar", "Imagem copiada da internet"];

/**
 * Fotos de lugares enviadas pelo app. Aprovar publica duas versões menores e
 * sem os metadados da câmera; o original é apagado depois da decisão.
 */
export function FotosLugares({ pode }: { pode: boolean }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [aberta, setAberta] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const d = await rpcAdmin<Dados>("admin_fotos_lugar");
      setDados(d);
      const storage = supabaseAdmin().storage;
      const fila = d.itens.filter((f) => f.status === "em_analise").map((f) => f.caminho);
      const { data } = fila.length ? await storage.from("lugares-envios").createSignedUrls(fila, 600) : { data: [] };
      const assinados = new Map((data ?? []).map((x) => [x.path, x.signedUrl]));
      setLinks(
        Object.fromEntries(
          d.itens.flatMap((f) => {
            const url = f.status === "aprovada" ? storage.from("lugares").getPublicUrl(`${f.user_id}/${f.id}.jpg`).data.publicUrl : assinados.get(f.caminho);
            return url ? [[f.id, url]] : [];
          }),
        ),
      );
    } catch (e) {
      setErro((e as Error).message);
    }
  }, []);
  useEffect(() => {
    // Quem não modera não lê os envios: o banco recusaria a consulta.
    if (!pode) return;
    const inicio = setTimeout(() => void carregar(), 0);
    return () => clearTimeout(inicio);
  }, [carregar, pode]);

  async function decidir(foto: Foto, decisao: "aprovar" | "recusar" | "remover") {
    setErro(null);
    setOcupada(foto.id);
    try {
      if (decisao === "aprovar") await publicarFotoLugar(foto);
      await rpcAdmin("admin_foto_lugar_decidir", { p_id: foto.id, p_decisao: decisao, p_motivo: decisao === "aprovar" ? null : motivo });
      // Limpeza depois de decidir: se falhar, a decisão continua valendo.
      const storage = supabaseAdmin().storage;
      if (decisao === "remover") await storage.from("lugares").remove([`${foto.user_id}/${foto.id}.jpg`, `${foto.user_id}/${foto.id}-mini.jpg`]);
      else await storage.from("lugares-envios").remove([foto.caminho]);
      setMotivo("");
      setAberta(null);
      await carregar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupada(null);
    }
  }

  if (!pode) return null;
  return (
    <section className="mt-4 admin-surface bg-fundo p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-bold">Fotos de lugares</h2>
        {dados ? <span className="text-xs text-cinza">{numero(dados.em_analise)} para revisar</span> : null}
      </div>
      {erro ? <p role="alert" className="mt-3 rounded-2xl bg-perigo-fundo p-3 text-sm text-perigo">{erro}</p> : null}
      {!dados ? (
        erro ? null : <p className="mt-3 text-sm text-cinza">Carregando…</p>
      ) : dados.itens.length === 0 ? (
        <p className="mt-3 text-sm text-cinza">Nenhuma foto enviada.</p>
      ) : (
        <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {dados.itens.map((f) => (
            <li key={f.id} className="rounded-2xl bg-suave p-4 text-[13px]">
              {links[f.id] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={links[f.id]} alt={`Foto enviada de ${f.lugar}`} className="aspect-square w-full rounded-xl object-cover" />
              ) : (
                <p className="grid aspect-square w-full place-items-center rounded-xl bg-fundo text-cinza">Foto indisponível</p>
              )}
              <p className="mt-3 font-semibold">{f.lugar}</p>
              <p className="text-xs text-cinza">{f.endereco ?? "Sem endereço no mapa"}</p>
              <p className="mt-1 text-xs text-cinza">
                Enviada por {f.autor ?? "—"} · {haQuanto(f.criado_em)}
                {f.status === "em_analise" && f.tem_foto ? " · vai substituir a foto atual" : ""}
              </p>
              <a
                href={`https://www.google.com/search?q=${encodeURIComponent(`${f.lugar} ${f.endereco ?? ""}`)}`}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block text-xs font-semibold text-azul-escuro underline"
              >
                Pesquisar o lugar
              </a>
              <div className="mt-3 flex gap-2">
                {f.status === "em_analise" ? (
                  <button disabled={ocupada !== null || !links[f.id]} onClick={() => decidir(f, "aprovar")} className="h-9 rounded-full bg-tinta px-4 font-bold text-white disabled:opacity-50">
                    {ocupada === f.id ? "Salvando…" : "Aprovar"}
                  </button>
                ) : (
                  <span className="self-center rounded-full bg-verde-fundo px-2.5 py-1 text-[11px] font-bold text-verde-texto">Aprovada</span>
                )}
                <button
                  disabled={ocupada !== null}
                  onClick={() => {
                    setMotivo("");
                    setAberta(aberta === f.id ? null : f.id);
                  }}
                  className="h-9 rounded-full border border-[#DDE1E8] px-4 font-bold text-perigo disabled:opacity-50"
                >
                  {f.status === "em_analise" ? "Recusar" : "Tirar do mapa"}
                </button>
              </div>
              {aberta === f.id ? (
                <div className="mt-3 rounded-2xl border border-[#DDE1E8] bg-fundo p-3">
                  <p className="text-xs font-bold">Motivo (quem enviou vê no app)</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {MOTIVOS.map((m) => (
                      <button key={m} onClick={() => setMotivo(m)} className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${motivo === m ? "bg-tinta text-white" : "bg-suave"}`}>
                        {m}
                      </button>
                    ))}
                  </div>
                  <input aria-label="Motivo" maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="ou escreva o motivo" className="mt-2 h-9 w-full rounded-full bg-suave px-3 outline-none" />
                  <button
                    disabled={ocupada !== null || motivo.trim().length < 3}
                    onClick={() => decidir(f, f.status === "em_analise" ? "recusar" : "remover")}
                    className="mt-2 h-9 w-full rounded-full border border-[#DDE1E8] font-bold text-perigo disabled:opacity-50"
                  >
                    {f.status === "em_analise" ? "Recusar e avisar" : "Tirar do mapa e avisar"}
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
