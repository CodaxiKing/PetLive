"use client";
import { useState } from "react";
import { dataHora, DIAS_SEMANA } from "@/lib/lojista/formato";
import { removerFolga, salvarFolga, salvarHorarios, type Horario } from "@/lib/lojista/painel";
import { supabaseLojista } from "@/lib/lojista/supabase";
import { Aviso, Botao, Campo, Cartao, Entrada } from "../ui";
import { Rodape, useSalvar, type PropsSecao } from "./comum";

type Turno = { opens: string; closes: string };
/** Um item por dia da semana (0 = domingo). Lista vazia é dia fechado. */
type Semana = Turno[][];
const ORDEM = [1, 2, 3, 4, 5, 6, 0];
const MAX_TURNOS = 2;
const TURNO_PADRAO: Turno = { opens: "09:00", closes: "18:00" };
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

function semanaDe(horarios: Horario[]): Semana {
  const semana: Semana = DIAS_SEMANA.map(() => []);
  for (const h of horarios) semana[h.weekday]?.push({ opens: h.opens.slice(0, 5), closes: h.closes.slice(0, 5) });
  return semana;
}
/** Primeiro problema da semana, em frase para o lojista; null se está tudo certo. */
function problema(semana: Semana): string | null {
  for (const dia of ORDEM) {
    const turnos = semana[dia], nome = DIAS_SEMANA[dia];
    for (const t of turnos) {
      if (!HORA.test(t.opens) || !HORA.test(t.closes)) return `${nome}: preencha a hora de abrir e a de fechar.`;
      if (t.closes <= t.opens) return `${nome}: a loja precisa fechar depois de abrir. Para fechar à meia-noite, use 23:59.`;
    }
    for (let a = 0; a < turnos.length; a++) for (let b = a + 1; b < turnos.length; b++)
      if (turnos[a].opens < turnos[b].closes && turnos[b].opens < turnos[a].closes) return `${nome}: os turnos estão se cruzando.`;
  }
  return null;
}

export function Horarios({ painel, podeEditar, aoSalvar }: PropsSecao) {
  const [semana, setSemana] = useState<Semana>(() => semanaDe(painel.horarios));
  const salvar = useSalvar();
  const mudarDia = (dia: number, turnos: Turno[]) => { setSemana(s => s.map((t, i) => i === dia ? turnos : t)); salvar.limpar(); };
  const mudarTurno = (dia: number, n: number, campo: keyof Turno, valor: string) => mudarDia(dia, semana[dia].map((t, i) => i === n ? { ...t, [campo]: valor } : t));
  const copiar = (dia: number) => { setSemana(s => s.map(() => s[dia].map(t => ({ ...t })))); salvar.limpar(); };
  const vazia = semana.every(t => t.length === 0);

  async function gravar() {
    const erro = problema(semana);
    if (erro) { salvar.falhar(erro); return; }
    const lista: Horario[] = semana.flatMap((turnos, weekday) => [...turnos].sort((a, b) => a.opens.localeCompare(b.opens)).map(t => ({ weekday, opens: t.opens, closes: t.closes })));
    await salvar.executar(async () => {
      await salvarHorarios(supabaseLojista(), painel.loja.id, lista);
      await aoSalvar();
      return vazia ? "Horários salvos. A loja ficou sem nenhum dia aberto." : "Horários salvos.";
    });
  }

  return <Cartao titulo="Horários" descricao="Os dias e as horas em que a loja atende. Um dia pode ter dois turnos, por exemplo com pausa para o almoço.">
    <fieldset disabled={!podeEditar || salvar.ocupado}>
      <ul className="flex flex-col gap-3">
        {ORDEM.map(dia => { const turnos = semana[dia], nome = DIAS_SEMANA[dia]; return <li key={dia} className="rounded-2xl bg-suave px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <label className="flex w-32 cursor-pointer items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={turnos.length > 0} onChange={e => mudarDia(dia, e.target.checked ? [{ ...TURNO_PADRAO }] : [])} className="size-5 shrink-0 accent-azul-escuro" />
              {nome}
            </label>
            {turnos.length === 0 ? <span className="text-sm text-cinza">Fechado</span> : <div className="flex flex-col gap-2">
              {turnos.map((t, n) => <div key={n} className="flex flex-wrap items-center gap-2 text-sm">
                <Entrada type="time" value={t.opens} onChange={e => mudarTurno(dia, n, "opens", e.target.value)} aria-label={`${nome}, turno ${n + 1}, abre às`} className="w-auto!" />
                <span className="text-cinza">até</span>
                <Entrada type="time" value={t.closes} onChange={e => mudarTurno(dia, n, "closes", e.target.value)} aria-label={`${nome}, turno ${n + 1}, fecha às`} className="w-auto!" />
                {podeEditar && turnos.length > 1 ? <button type="button" onClick={() => mudarDia(dia, turnos.filter((_, i) => i !== n))} className="text-xs font-bold text-perigo underline disabled:opacity-50">Tirar turno</button> : null}
              </div>)}
            </div>}
            {podeEditar && turnos.length > 0 ? <div className="flex flex-wrap gap-x-4 gap-y-1 md:ml-auto">
              {turnos.length < MAX_TURNOS ? <button type="button" onClick={() => mudarDia(dia, [...turnos, { opens: "", closes: "" }])} className="min-h-11 text-sm font-bold text-azul-escuro underline disabled:opacity-50">Adicionar turno</button> : null}
              <button type="button" onClick={() => copiar(dia)} className="min-h-11 text-sm font-bold text-azul-escuro underline disabled:opacity-50">Copiar para os outros dias</button>
            </div> : null}
          </div>
        </li>; })}
      </ul>
    </fieldset>
    <p className="mt-3 text-xs text-cinza">Os horários valem no horário de Brasília. Salvar troca a semana inteira pelo que está na tela.</p>
    <Rodape salvar={salvar} aoSalvar={() => { void gravar(); }} podeEditar={podeEditar} rotulo="Salvar horários" />
  </Cartao>;
}

/** Texto de um campo datetime-local -> instante ISO, no fuso do navegador. */
function instante(texto: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(texto)) return null;
  const d = new Date(texto);
  return Number.isNaN(d.getTime()) ? null : d;
}
const DIA_MS = 86_400_000;

export function Folgas({ painel, podeEditar, aoSalvar }: PropsSecao) {
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [motivo, setMotivo] = useState("");
  const [removendo, setRemovendo] = useState<number | null>(null);
  const salvar = useSalvar();
  const remocao = useSalvar();

  async function adicionar() {
    const de = instante(inicio), ate = instante(fim);
    if (!de || !ate) { salvar.falhar("Preencha quando a folga começa e quando termina."); return; }
    if (ate <= de) { salvar.falhar("A folga precisa terminar depois de começar."); return; }
    if (ate.getTime() < Date.now()) { salvar.falhar("Esta folga já passou."); return; }
    if (ate.getTime() - de.getTime() > 90 * DIA_MS) { salvar.falhar("A folga pode ter no máximo 90 dias."); return; }
    await salvar.executar(async () => {
      await salvarFolga(supabaseLojista(), painel.loja.id, de.toISOString(), ate.toISOString(), motivo.trim() || null);
      setInicio(""); setFim(""); setMotivo("");
      await aoSalvar();
      return "Folga marcada.";
    });
  }
  async function remover(id: number) {
    if (removendo !== null) return;
    setRemovendo(id);
    await remocao.executar(async () => { await removerFolga(supabaseLojista(), id); await aoSalvar(); return "Folga removida."; });
    setRemovendo(null);
  }

  return <Cartao titulo="Folgas e feriados" descricao="Períodos em que a loja não atende, fora do horário normal.">
    {painel.folgas.length ? <ul className="flex flex-col gap-2">
      {painel.folgas.map(f => <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-suave px-4 py-3 text-sm">
        <span><span className="font-semibold">{dataHora(f.starts_at)} até {dataHora(f.ends_at)}</span>{f.reason ? <span className="text-cinza"> · {f.reason}</span> : null}</span>
        {podeEditar ? <Botao variante="perigo" pequeno onClick={() => { void remover(f.id); }} disabled={removendo !== null}>{removendo === f.id ? "Removendo…" : "Remover"}</Botao> : null}
      </li>)}
    </ul> : <p className="text-sm text-cinza">Nenhuma folga marcada daqui para frente.</p>}
    {remocao.recado ? <div className="mt-3"><Aviso tipo={remocao.recado.tipo}>{remocao.recado.texto}</Aviso></div> : null}

    {podeEditar ? <div className="mt-5 border-t border-borda pt-5">
      <h3 className="text-sm font-bold">Marcar folga</h3>
      <fieldset disabled={salvar.ocupado} className="mt-3 grid gap-4 md:grid-cols-2">
        <Campo rotulo="Começa em"><Entrada type="datetime-local" value={inicio} onChange={e => setInicio(e.target.value)} /></Campo>
        <Campo rotulo="Termina em"><Entrada type="datetime-local" value={fim} min={inicio || undefined} onChange={e => setFim(e.target.value)} /></Campo>
        <Campo rotulo="Motivo" ajuda="Opcional. Exemplo: feriado, férias, reforma." className="md:col-span-2">
          <Entrada value={motivo} onChange={e => setMotivo(e.target.value)} maxLength={120} />
        </Campo>
      </fieldset>
      <p className="mt-3 text-xs text-cinza">Use a data e a hora deste computador. A lista acima mostra no horário de Brasília.</p>
      <Rodape salvar={salvar} aoSalvar={() => { void adicionar(); }} podeEditar rotulo="Marcar folga" />
    </div> : null}
  </Cartao>;
}
