// Regras do alerta de clima: lê a previsão, diz se está bom para o pet e
// decide os avisos. Sem imports: roda no Deno e nos testes do app.
//
// ATENÇÃO: os limites abaixo são provisórios. Um veterinário precisa
// revisar antes do lançamento.
export const LIMITES = {
  /** Graus do ar. */
  atencao: 28,
  evite: 32,
  extremo: 37,
  /** Sensação térmica que também pede para evitar a rua. */
  sensacaoEvite: 38,
  /** Pet idoso, de focinho curto ou de pelo grosso: "evite" e "extremo" chegam antes. */
  folgaSensivel: 2,
  frio: 10,
  frioIdoso: 12,
  chuvaForteMm: 10,
} as const;

/** Uma hora da previsão: instante, graus, sensação, chuva em mm e trovoada. */
export type Hora = { h: string; t: number; s: number | null; c: number; r: boolean };
export type Nivel = 'bom' | 'atencao' | 'evite' | 'extremo';
export type TipoClima = 'calor' | 'extremo' | 'chuva' | 'frio';
export type PetClima = { id: string; nome: string; especie: string; raca: string | null; sexo: string | null; idoso: boolean; avisar: boolean };
export type Contexto = {
  tutor_id: string; celula: string; lat: number; lng: number; nome: string; origem: 'celular' | 'cidade'; fuso: string;
  calor: boolean; extremo: boolean; chuva: boolean; frio: boolean; hora_manha: number;
  silencio: boolean; calmo: boolean; enviados: TipoClima[]; pets: PetClima[];
};
export type Situacao = 'extremo' | 'chuva' | 'calor' | 'atencao' | 'frio' | 'bom';
export type Resumo = {
  situacao: Situacao;
  /** O gráfico mostra hoje; depois das 20h, amanhã. */
  dia: 'hoje' | 'amanha';
  agora: number;
  sensacao: number | null;
  maxima: { t: number; hora: number };
  /** Menor temperatura das próximas 14 horas. */
  minima: { t: number; hora: number };
  /** Minutos até a chuva forte; 0 se já começou. */
  chuvaEm: number | null;
  horas: { hora: number; t: number; nivel: Nivel }[];
  passeio: { ate: number | null; depois: number | null; maisFresco: number | null };
  pets: { id: string; nome: string; motivos: string[] }[];
  /** Quando sair (com cachorro) ou como refrescar a casa (só gatos). */
  frase: string;
};

const MIN = 60_000;
const HORA = 60 * MIN;

/** Previsão do MET Norway (Locationforecast 2.0): só as horas, sem os blocos de 6 h. */
export function converterMet(json: unknown): Hora[] {
  const serie = (json as { properties?: { timeseries?: unknown } } | null)?.properties?.timeseries;
  if (!Array.isArray(serie)) throw new Error('Previsão em formato inesperado');
  const horas: Hora[] = [];
  for (const item of serie) {
    const d = item?.data;
    const t = d?.instant?.details?.air_temperature;
    if (!d?.next_1_hours || typeof t !== 'number' || !Number.isFinite(t) || Number.isNaN(Date.parse(item.time))) continue;
    const s = d.instant.details.apparent_air_temperature;
    const c = d.next_1_hours.details?.precipitation_amount;
    horas.push({
      h: new Date(item.time).toISOString(), t, s: typeof s === 'number' ? s : null, c: typeof c === 'number' ? c : 0,
      r: String(d.next_1_hours.summary?.symbol_code ?? '').includes('thunder'),
    });
    if (horas.length === 60) break;
  }
  if (!horas.length) throw new Error('Previsão sem horas');
  return horas;
}

/** A previsão nova começa agora; as horas que já passaram hoje vêm da antiga. */
export function juntar(antigas: Hora[], novas: Hora[]): Hora[] {
  const inicio = Date.parse(novas[0].h);
  return [...antigas.filter((a) => Date.parse(a.h) < inicio && Date.parse(a.h) > inicio - 24 * HORA), ...novas];
}

const formatos = new Map<string, Intl.DateTimeFormat>();
/** Dia (AAAA-MM-DD) e hora no fuso do tutor. */
export function local(ms: number, fuso: string): { dia: string; hora: number } {
  let f = formatos.get(fuso);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
    formatos.set(fuso, f);
  }
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) };
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const FOCINHO_CURTO = /pug|bul+dog|buldogue|shih|boxer|pequines|lhasa|boston|cavalier|dogue de bordeaux|persa|exotico|himalai/;
const PELO_GROSSO = /samoieda|husky|malamute|akita|chow|spitz|lulu|sao bernardo|terra.?nova|bernes|pastor alem|golden|border collie|maine coon|noruegu|siberiano|angora/;

/** Por que o pet sente mais o calor ou o frio. */
export function motivos(pet: Pick<PetClima, 'raca' | 'idoso'>, para: 'calor' | 'frio' = 'calor'): string[] {
  const raca = semAcento(pet.raca ?? '');
  const lista = pet.idoso ? ['sênior'] : [];
  if (para === 'calor' && FOCINHO_CURTO.test(raca)) lista.push('focinho curto');
  if (para === 'calor' && PELO_GROSSO.test(raca)) lista.push('pelo grosso');
  return lista;
}

export function nivel(t: number, sensacao: number | null, sensivel = false): Nivel {
  const folga = sensivel ? LIMITES.folgaSensivel : 0;
  if (t >= LIMITES.extremo - folga) return 'extremo';
  if (t >= LIMITES.evite - folga || (sensacao ?? 0) >= LIMITES.sensacaoEvite - folga) return 'evite';
  return t >= LIMITES.atencao ? 'atencao' : 'bom';
}

/** O que a tela mostra. Nulo quando a previsão guardada já não cobre agora. */
export function resumir(horas: Hora[], fuso: string, pets: PetClima[], agora = Date.now()): Resumo | null {
  const atual = horas.find((x) => Date.parse(x.h) <= agora && Date.parse(x.h) + HORA > agora)
    ?? horas.find((x) => Date.parse(x.h) > agora && Date.parse(x.h) - agora <= HORA);
  if (!atual) return null;
  const sensivel = pets.some((p) => motivos(p).length > 0);
  const hoje = local(agora, fuso);
  const dia = hoje.hora >= 20 ? 'amanha' : 'hoje';
  const alvo = dia === 'hoje' ? hoje.dia : local(agora + 24 * HORA, fuso).dia;
  const doDia = horas
    .map((x) => ({ ...x, l: local(Date.parse(x.h), fuso) }))
    .filter((x) => x.l.dia === alvo && x.l.hora >= 5 && x.l.hora <= 22)
    .map((x) => ({ hora: x.l.hora, t: Math.round(x.t), nivel: nivel(x.t, x.s, sensivel) }));
  if (!doDia.length) return null;

  const maxima = doDia.reduce((a, b) => (b.t > a.t ? b : a));
  const noite = horas.filter((x) => Date.parse(x.h) >= agora - HORA && Date.parse(x.h) <= agora + 14 * HORA);
  const fria = noite.reduce((a, b) => (b.t < a.t ? b : a), atual);
  const chuva = proximaChuva(horas, agora);

  // Horas para sair em volta das quentes: "até as 8h ou depois das 18h". De
  // manhã, até a última hora boa; à noite, assim que o calor forte passa.
  const fortes = doDia.filter((x) => x.nivel === 'evite' || x.nivel === 'extremo');
  const mornas = doDia.filter((x) => x.nivel !== 'bom');
  const quentes = fortes.length ? fortes : mornas;
  const antes = (lista: typeof doDia) => (lista.length ? doDia.filter((x) => x.hora < lista[0].hora).pop()?.hora ?? null : null);
  const ultimaQuente = quentes[quentes.length - 1];
  const frescas = doDia.filter((x) => dia === 'amanha' || x.hora >= hoje.hora);
  const passeio = {
    ate: antes(mornas) ?? antes(quentes),
    depois: ultimaQuente ? (doDia.find((x) => x.hora > ultimaQuente.hora)?.hora ?? null) : null,
    maisFresco: frescas.length ? frescas.reduce((a, b) => (b.t < a.t ? b : a)).hora : null,
  };

  const nivelAgora = nivel(atual.t, atual.s, sensivel);
  const vem = frescas.map((x) => x.nivel);
  const limiteFrio = pets.some((p) => p.idoso) ? LIMITES.frioIdoso : LIMITES.frio;
  const situacao: Situacao = nivelAgora === 'extremo' ? 'extremo'
    : chuva !== null ? 'chuva'
    : vem.includes('extremo') || vem.includes('evite') ? 'calor'
    : vem.includes('atencao') ? 'atencao'
    : fria.t <= limiteFrio && (hoje.hora >= 16 || hoje.hora < 7 || atual.t <= limiteFrio) ? 'frio'
    : 'bom';
  return {
    situacao, dia, agora: Math.round(atual.t), sensacao: atual.s === null ? null : Math.round(atual.s),
    maxima: { t: maxima.t, hora: maxima.hora },
    minima: { t: Math.round(fria.t), hora: local(Date.parse(fria.h), fuso).hora },
    chuvaEm: chuva, horas: doDia, passeio,
    pets: pets.map((p) => ({ id: p.id, nome: p.nome, motivos: motivos(p, situacao === 'frio' ? 'frio' : 'calor') })).filter((p) => p.motivos.length),
    frase: pets.some((p) => p.especie === 'cao') ? fraseDoPasseio(passeio, dia === 'hoje' ? hoje.hora : 0) : 'Deixe água fresca e um lugar ventilado.',
  };
}

/** Minutos até a trovoada ou chuva forte nas próximas 2 horas. */
export function proximaChuva(horas: Hora[], agora: number): number | null {
  const x = horas.find((h) => (h.r || h.c >= LIMITES.chuvaForteMm) && Date.parse(h.h) + HORA > agora && Date.parse(h.h) <= agora + 2 * HORA);
  return x ? Math.max(0, Math.round((Date.parse(x.h) - agora) / MIN)) : null;
}

/** "a Nina", "o Tom", "Nina e Tom" ou "os pets". */
export function nomes(pets: Pick<PetClima, 'nome' | 'sexo'>[]): string {
  if (pets.length === 1) return `${pets[0].sexo === 'femea' ? 'a ' : pets[0].sexo === 'macho' ? 'o ' : ''}${pets[0].nome}`;
  if (pets.length === 2) return `${pets[0].nome} e ${pets[1].nome}`;
  return 'os pets';
}

/** "Passeie até as 8h ou depois das 18h.", sem horários que já passaram. */
export function fraseDoPasseio(p: Resumo['passeio'], horaAgora = 0): string {
  const partes = [p.ate !== null && p.ate >= horaAgora ? `até as ${p.ate}h` : null, p.depois !== null ? `depois das ${p.depois}h` : null].filter(Boolean);
  if (partes.length) return `Passeie ${partes.join(' ou ')}.`;
  return p.maisFresco !== null ? `Prefira sair perto das ${p.maisFresco}h, a hora mais fresca.` : 'Prefira ficar em casa.';
}

export type AvisoClima = { tipo: TipoClima; titulo: string; corpo: string };

/** Avisos que cabem agora. O banco ainda garante um de cada tipo por dia. */
export function decidirAvisos(ctx: Contexto, horas: Hora[], agora = Date.now()): AvisoClima[] {
  const pets = ctx.pets.filter((p) => p.avisar);
  if (ctx.silencio || !pets.length) return [];
  const r = resumir(horas, ctx.fuso, pets, agora);
  if (!r) return [];
  const { hora } = local(agora, ctx.fuso);
  const quem = nomes(pets);
  const caes = pets.filter((p) => p.especie === 'cao');
  const pode = (tipo: TipoClima) => ctx[tipo] && !ctx.enviados.includes(tipo);
  const avisos: AvisoClima[] = [];

  if (r.situacao === 'extremo' && pode('extremo')) {
    avisos.push({ tipo: 'extremo', titulo: `Calor extremo agora: ${r.agora} °C`, corpo: `Deixe ${quem} na sombra, com água fresca. Nunca deixe o pet no carro parado.` });
  }
  if (r.chuvaEm !== null && pode('chuva')) {
    const quando = r.chuvaEm < 15 ? 'agora' : r.chuvaEm < 90 ? 'em cerca de 1 hora' : 'em cerca de 2 horas';
    avisos.push({ tipo: 'chuva', titulo: `Chuva forte ${quando}`, corpo: `Feche as janelas e deixe um cantinho calmo para ${quem}.` });
  }
  // Calor do dia: de manhã, a tempo de mudar o passeio.
  const forte = r.dia === 'hoje' && r.horas.some((x) => x.hora >= hora && (x.nivel === 'evite' || x.nivel === 'extremo'));
  if (forte && hora >= ctx.hora_manha && hora < 12 && !avisos.some((a) => a.tipo === 'extremo') && pode('calor')) {
    avisos.push({
      tipo: 'calor', titulo: `Calor forte hoje: até ${r.maxima.t} °C`,
      corpo: caes.length ? `O asfalto pode queimar as patas. ${r.frase}` : `Deixe água fresca e um lugar ventilado para ${quem}.`,
    });
  }
  const limiteFrio = pets.some((p) => p.idoso) ? LIMITES.frioIdoso : LIMITES.frio;
  if (hora >= 17 && hora < 21 && r.minima.t <= limiteFrio && !ctx.calmo && pode('frio')) {
    avisos.push({ tipo: 'frio', titulo: `Frio à noite: ${r.minima.t} °C`, corpo: `Tire a caminha do chão e do vento e deixe uma manta para ${quem}.` });
  }
  return avisos;
}
