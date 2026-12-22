import type { Resumo } from './clima';

/** Título do topo e do cartão do Início. */
export function tituloClima(r: Resumo): string {
  const quando = r.dia === 'amanha' ? 'amanhã' : 'hoje';
  switch (r.situacao) {
    case 'extremo': return 'Calor extremo agora';
    case 'chuva': return 'Chuva forte a caminho';
    case 'calor': return `Calor forte ${quando}`;
    case 'atencao': return `Calor moderado ${quando}`;
    case 'frio': return 'Frio à noite';
    default: return 'Bom para passear';
  }
}

export function quandoChove(min: number): string {
  if (min < 15) return 'Agora';
  return min < 90 ? 'Em 1 hora' : 'Em 2 horas';
}

/** Cartão do Início: só aparece quando há algo a fazer. */
export function cartaoClima(r: Resumo): { titulo: string; sub: string } | null {
  switch (r.situacao) {
    case 'extremo': return { titulo: `${tituloClima(r)}: ${r.agora} °C`, sub: 'Pet na sombra, com água fresca' };
    case 'chuva': return { titulo: 'Chuva forte', sub: `${quandoChove(r.chuvaEm ?? 0)}. Prepare um cantinho calmo` };
    case 'calor': return { titulo: `${tituloClima(r)}: ${r.maxima.t} °C`, sub: r.frase };
    case 'frio': return { titulo: `Frio à noite: ${r.minima.t} °C`, sub: 'Tire a caminha do chão e do vento' };
    default: return null;
  }
}
