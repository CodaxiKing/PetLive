import type { NomeIcone } from '../components/Icone';
import type { CategoriaLugar } from './lugares';

/** 'pet_friendly' chega da tela Pet friendly ("Ver no mapa"). */
export type Filtro = 'todos' | CategoriaLugar | '24h' | 'salvos' | 'pet_friendly';

// Serviços mais usados primeiro; a faixa permite acessar os demais filtros.
export const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos' },
  { valor: 'clinica', rotulo: 'Clínicas' },
  { valor: 'petshop', rotulo: 'Petshops' },
  { valor: 'banho_tosa', rotulo: 'Banho e tosa' },
  { valor: 'creche', rotulo: 'Creches' },
  { valor: 'hotelzinho', rotulo: 'Hotelzinhos' },
  { valor: '24h', rotulo: '24 h' },
  { valor: 'salvos', rotulo: 'Salvos' },
];

export const ICONE_CATEGORIA: Record<CategoriaLugar, NomeIcone> = {
  clinica: 'cruz',
  banho_tosa: 'gota',
  petshop: 'loja',
  creche: 'casa',
  hotelzinho: 'cama',
  parque: 'passeio',
  praia: 'sol',
  restaurante: 'tigela',
  hotel: 'predio',
};

export const FILTROS_DE_ATALHO: Filtro[] = [...FILTROS.map((f) => f.valor), 'pet_friendly'];

/** Para o cartão "Nada por perto": "Não achamos creches perto de você." */
export const NOME_NO_PLURAL: Record<Filtro, string> = {
  todos: 'lugares pet',
  clinica: 'clínicas',
  petshop: 'petshops',
  banho_tosa: 'lugares de banho e tosa',
  creche: 'creches',
  hotelzinho: 'hotelzinhos',
  '24h': 'clínicas abertas 24 h',
  salvos: 'lugares salvos',
  pet_friendly: 'lugares pet friendly',
  parque: 'parques',
  praia: 'praias',
  restaurante: 'restaurantes',
  hotel: 'hotéis',
};

/** Raio do mapa (protótipo: "em 3 km"); o cartão sem resultados oferece 10 km. */
export const RAIO_PADRAO_KM = 3;
export const RAIO_AMPLO_KM = 10;

/** "hoje", "ontem" ou "há 3 dias". */
export function haQuanto(data: Date): string {
  const dias = Math.floor((Date.now() - data.getTime()) / 86_400_000);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'ontem';
  return `há ${dias} dias`;
}
