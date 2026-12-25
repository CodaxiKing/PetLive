"use client";

import { useEffect, useState } from "react";
import { Cabecalho, numero, useAdmin } from "@/components/admin/Painel";
import { Erro, Esqueleto, Situacao } from "@/components/admin/Pecas";
import { rpcAdmin } from "@/lib/admin/supabase";

type Limites = {
  ativo: boolean; pets_gratis: number; documentos_gratis: number; versao: number; atualizado_em: string | null;
  simulado: { pets: number; documentos: number };
  contas_gratis: number; contas_premium: number;
  pets_contas: number; pets_leitura: number; pets_no_limite: number; documentos_contas: number; afetadas: number;
  compra_confirmada: boolean;
};
type Rascunho = { ativo: boolean; pets: string; documentos: string };

const inteiroEntre = (v: string, max: number) => (/^\d{1,3}$/.test(v.trim()) && Number(v) >= 1 && Number(v) <= max ? Number(v) : null);
const contas = (n: number) => `${numero(n)} ${n === 1 ? "conta" : "contas"}`;

/** Limites do plano grátis: simular o efeito, ligar, desligar e mudar os números. */
export default function LimitesDoGratis() {
  const admin = useAdmin();
  return ["super", "financeiro", "leitura"].includes(admin.papel) ? <Editor podeEditar={admin.papel === "super"} /> : <Erro>Sua função não permite consultar os limites.</Erro>;
}

function Editor({ podeEditar }: { podeEditar: boolean }) {
  const [dados, setDados] = useState<Limites | null>(null);
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [repetir, setRepetir] = useState(0);

  const pets = rascunho ? inteiroEntre(rascunho.pets, 20) : null;
  const documentos = rascunho ? inteiroEntre(rascunho.documentos, 100) : null;
  const valido = !rascunho || (pets !== null && documentos !== null);

  useEffect(() => {
    if (!valido) return;
    let ativo = true;
    const timer = setTimeout(() => {
      setCalculando(true);
      rpcAdmin<Limites>("admin_limites", { p_pets: pets, p_documentos: documentos }).then(
        (d) => {
          if (!ativo) return;
          setDados(d);
          setErro(null);
          setCalculando(false);
          setRascunho((r) => r ?? { ativo: d.ativo, pets: String(d.pets_gratis), documentos: String(d.documentos_gratis) });
        },
        (e: Error) => { if (ativo) { setErro(e.message); setCalculando(false); } },
      );
    }, 250);
    return () => { ativo = false; clearTimeout(timer); };
  }, [pets, documentos, valido, repetir]);

  function editar(parte: Partial<Rascunho>) {
    setRascunho((r) => (r ? { ...r, ...parte } : r));
    setConfirmar(false);
    setAviso("");
  }
  function recomecar() {
    setRascunho(null);
    setConfirmar(false);
    setAviso("");
    setErro(null);
    setRepetir((n) => n + 1);
  }
  async function salvar() {
    if (!dados || !rascunho || pets === null || documentos === null || salvando) return;
    setSalvando(true);
    try {
      await rpcAdmin("admin_limites_salvar", { p_ativo: rascunho.ativo, p_pets: pets, p_documentos: documentos, p_versao: dados.versao });
      recomecar();
      setAviso(rascunho.ativo ? "Salvo. Os limites estão valendo no app." : "Salvo. Os limites estão desligados.");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar.");
      setConfirmar(false);
    } finally {
      setSalvando(false);
    }
  }

  const mudou = Boolean(dados && rascunho && (rascunho.ativo !== dados.ativo || pets !== dados.pets_gratis || documentos !== dados.documentos_gratis));
  // O impacto na tela tem que ser o dos números digitados antes de confirmar.
  const atual = Boolean(dados && !calculando && dados.simulado.pets === pets && dados.simulado.documentos === documentos);

  return (
    <>
      <Cabecalho titulo="Limites do plano grátis" subtitulo="Quanto cabe no grátis e quem seria afetado">
        <button type="button" className="admin-botao" onClick={recomecar}>Atualizar</button>
      </Cabecalho>
      {aviso ? <p role="status" className="admin-aviso admin-aviso-bom">{aviso}</p> : null}
      {erro ? <div className="mb-4"><Erro tentar={recomecar}>{erro}</Erro></div> : null}

      {!dados || !rascunho ? (erro ? null : <Esqueleto linhas={4} altura={280} />) : (
        <>
          {!dados.compra_confirmada ? (
            <p className="admin-aviso">Nenhuma compra do Premium foi confirmada pela loja ainda. Se ligar os limites agora, quem chegar neles pode não conseguir assinar.</p>
          ) : null}
          <div className="admin-grade admin-grade-meio">
            <section className="admin-bloco" aria-label="Regra do plano grátis">
              <div className="admin-bloco-titulo"><h2>Regra</h2><Situacao status={dados.ativo ? "limite_ligado" : "limite_desligado"} /></div>
              <form className="admin-formulario" onSubmit={(e) => { e.preventDefault(); if (mudou && atual) setConfirmar(true); }}>
                <label className="admin-chave">
                  <input type="checkbox" role="switch" checked={rascunho.ativo} disabled={!podeEditar || salvando} onChange={(e) => editar({ ativo: e.target.checked })} />
                  <span><b>Aplicar limites no app</b><small>Desligado, o plano grátis não tem limite de pets nem de documentos.</small></span>
                </label>
                <div className="admin-campos">
                  <label>Pets por conta<input inputMode="numeric" maxLength={2} value={rascunho.pets} disabled={salvando} aria-invalid={pets === null} onChange={(e) => editar({ pets: e.target.value })} /><small className={pets === null ? "text-perigo" : ""}>De 1 a 20. Pet em memória não conta.</small></label>
                  <label>Documentos de saúde por conta<input inputMode="numeric" maxLength={3} value={rascunho.documentos} disabled={salvando} aria-invalid={documentos === null} onChange={(e) => editar({ documentos: e.target.value })} /><small className={documentos === null ? "text-perigo" : ""}>De 1 a 100, somando todos os pets.</small></label>
                </div>
                {confirmar ? (
                  <div className="admin-confirmar" role="group" aria-label="Confirmar mudança">
                    <p>
                      {rascunho.ativo
                        ? <><b>{dados.ativo ? "Mudar" : "Ligar"} os limites para {contas(dados.contas_gratis)} no grátis?</b> Vale na hora. {dados.pets_contas ? `${contas(dados.pets_contas)} ${dados.pets_contas === 1 ? "fica" : "ficam"} com pets só em leitura.` : "Nenhuma conta fica com pet só em leitura."} Nada é apagado.</>
                        : <><b>{dados.ativo ? "Desligar os limites?" : "Salvar os números?"}</b> {dados.ativo ? "Todos voltam a adicionar pets e documentos sem limite." : "Os limites continuam desligados."}</>}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="admin-botao admin-botao-forte" disabled={salvando} onClick={salvar}>{salvando ? "Salvando…" : rascunho.ativo && !dados.ativo ? "Ligar limites" : dados.ativo && !rascunho.ativo ? "Desligar limites" : "Salvar números"}</button>
                      <button type="button" className="admin-botao" disabled={salvando} onClick={() => setConfirmar(false)}>Voltar</button>
                    </div>
                  </div>
                ) : podeEditar ? (
                  <button className="admin-botao admin-botao-forte" disabled={!mudou || !atual}>Revisar mudança</button>
                ) : <p className="admin-nota">Você pode simular os números. Só um super admin salva.</p>}
              </form>
              {dados.atualizado_em ? <p className="admin-nota">Última mudança em {new Date(dados.atualizado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}. O registro completo fica em Equipe.</p> : null}
            </section>

            <section className={`admin-bloco ${atual ? "" : "admin-carregando"}`} aria-label="Efeito nas contas" aria-busy={!atual}>
              <div className="admin-destaque" style={{ marginBottom: 12 }}>
                <div>
                  <h2>Contas afetadas com {numero(dados.simulado.pets)} {dados.simulado.pets === 1 ? "pet" : "pets"} e {numero(dados.simulado.documentos)} {dados.simulado.documentos === 1 ? "documento" : "documentos"}</h2>
                  <strong>{numero(dados.afetadas)}</strong>
                  <p>de {contas(dados.contas_gratis)} no plano grátis. {dados.contas_premium ? `${contas(dados.contas_premium)} no Premium, sem limite.` : ""}</p>
                </div>
              </div>
              <div className="admin-linhas admin-linhas-simples">
                <div><span>Passaram do limite de pets</span><b>{numero(dados.pets_contas)}</b><small>{numero(dados.pets_leitura)} {dados.pets_leitura === 1 ? "pet ficaria só em leitura" : "pets ficariam só em leitura"}</small></div>
                <div><span>Estão no limite de pets</span><b>{numero(dados.pets_no_limite)}</b><small>Usam tudo, mas não cadastram outro</small></div>
                <div><span>Chegaram ao limite de documentos</span><b>{numero(dados.documentos_contas)}</b><small>Veem os salvos, mas não enviam outro</small></div>
              </div>
              <p className="admin-nota">Uma conta pode estar em mais de uma linha. Vacinas, remédios, lembretes e SOS dos pets dentro do limite não mudam.</p>
            </section>
          </div>
        </>
      )}
    </>
  );
}
