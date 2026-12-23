import type { Href } from 'expo-router';
import type { Tom } from '../components/Design';
import type { NomeIcone } from '../components/Icone';

/**
 * O essencial primeiro: nos primeiros dias o Início mostra só saúde,
 * lembretes, SOS e mapa. Lojas, eventos, adoção e comunidade aparecem aos
 * poucos, um por vez, quando a pessoa já pegou o jeito. Nada fica trancado:
 * tudo continua em "Ver tudo".
 */
export const DIAS_ATE_EXPLORAR = 7;
/** De quantos em quantos dias o convite do Início muda. */
export const DIAS_POR_CONVITE = 3;

const DIA = 86_400_000;

export function diasDeConta(criadaEm: string | undefined, agora: number): number | null {
  const quando = criadaEm ? Date.parse(criadaEm) : NaN;
  return Number.isFinite(quando) ? Math.max(0, Math.floor((agora - quando) / DIA)) : null;
}

/** Uma semana de uso, ou os primeiros passos já feitos. Sem saber a data, não esconde nada. */
export function podeExplorar(criadaEm: string | undefined, passosCompletos: boolean, agora: number): boolean {
  const dias = diasDeConta(criadaEm, agora);
  return passosCompletos || dias === null || dias >= DIAS_ATE_EXPLORAR;
}

export type Convite = { chave: 'lojas' | 'pet_friendly' | 'eventos' | 'adocao' | 'comunidade'; titulo: string; sub: string; icone: NomeIcone; tom: Tom; destino: Href };

const CONVITES: Convite[] = [
  { chave: 'lojas', titulo: 'Lojas e serviços', sub: 'Banho, creche e petshops com preço', icone: 'loja', tom: 'azul', destino: '/lojas' },
  { chave: 'pet_friendly', titulo: 'Lugares pet friendly', sub: 'Onde o seu pet pode entrar com você', icone: 'pata', tom: 'azul', destino: '/mapa/pet-friendly' },
  { chave: 'eventos', titulo: 'Eventos pet', sub: 'Encontros e feiras perto de você', icone: 'calendario', tom: 'azul', destino: { pathname: '/mapa', params: { aba: 'eventos' } } },
  { chave: 'adocao', titulo: 'Adoção', sub: 'Conheça pets de ONGs verificadas', icone: 'coracao', tom: 'azul', destino: '/adocao' },
  { chave: 'comunidade', titulo: 'Comunidade', sub: 'Fotos e histórias de outros tutores', icone: 'balao', tom: 'azul', destino: '/comunidade' },
];

/** O convite da vez: um só, trocando a cada três dias. */
export function conviteDaVez(criadaEm: string | undefined, comComunidade: boolean, agora: number): Convite {
  const lista = CONVITES.filter((c) => c.chave !== 'comunidade' || comComunidade);
  const dias = diasDeConta(criadaEm, agora) ?? Math.floor(agora / DIA);
  return lista[Math.floor(dias / DIAS_POR_CONVITE) % lista.length];
}
