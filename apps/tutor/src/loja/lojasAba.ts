import { supabase } from '../lib/supabase'
import type { CategoriaLugar } from '../mapa/lugares'

/**
 * Aba Lojas (estilo vitrine de delivery): só os estabelecimentos cadastrados
 * no PetLive, aprovados, dentro do raio e com algum serviço ativo com preço.
 * Os lugares do mapa (Google, OpenStreetMap) não entram aqui.
 */

export type TipoLoja = 'clinica' | 'petshop' | 'banho_tosa' | 'creche' | 'hotel' | 'passeador' | 'outro'

export const TIPOS_LOJA: { valor: TipoLoja; rotulo: string }[] = [
  { valor: 'clinica', rotulo: 'Clínicas' },
  { valor: 'petshop', rotulo: 'Petshops' },
  { valor: 'banho_tosa', rotulo: 'Banho e tosa' },
  { valor: 'creche', rotulo: 'Creches' },
  { valor: 'hotel', rotulo: 'Hotelzinhos' },
  { valor: 'passeador', rotulo: 'Passeadores' },
]

export const ROTULO_TIPO_LOJA: Record<TipoLoja, string> = {
  clinica: 'Clínica',
  petshop: 'Petshop',
  banho_tosa: 'Banho e tosa',
  creche: 'Creche',
  hotel: 'Hotelzinho',
  passeador: 'Passeador',
  outro: 'Serviços pet',
}

export const RAIOS_LOJAS_KM = [2, 5, 10, 20] as const
export const RAIO_LOJAS_PADRAO_KM = 5

export type LojaPerto = {
  id: string
  name: string
  kind: TipoLoja
  place_id: string | null
  address: string | null
  neighborhood: string | null
  city: string | null
  lat: number
  lng: number
  phone: string | null
  photo_url: string | null
  aberta: boolean
  emergencia_24h: boolean
  rating_avg: number | null
  rating_count: number
  distancia_km: number
  a_partir_cents: number
  qtd_servicos: number
  servicos: string[]
}

export async function lojasPorPerto(
  posicao: { lat: number; lng: number },
  raioKm: number,
  tipo: TipoLoja | null,
): Promise<LojaPerto[]> {
  const { data, error } = await supabase.rpc('lojas_aba', {
    p_lat: posicao.lat,
    p_lng: posicao.lng,
    p_raio_km: raioKm,
    p_kind: tipo,
  })
  if (error) throw new Error(error.message)
  return Array.isArray(data) ? (data as LojaPerto[]) : []
}

/** Pin do mapa que representa a loja (o mapa só conhece as categorias de lugar). */
export function categoriaDaLoja(tipo: string): CategoriaLugar {
  switch (tipo) {
    case 'clinica':
      return 'clinica'
    case 'banho_tosa':
      return 'banho_tosa'
    case 'creche':
    case 'passeador':
      return 'creche'
    case 'hotel':
      return 'hotelzinho'
    default:
      return 'petshop'
  }
}

/** "Bairro, Cidade" ou o endereço, o que houver. */
export function localDaLoja(loja: Pick<LojaPerto, 'neighborhood' | 'city' | 'address'>): string | null {
  const regiao = [loja.neighborhood, loja.city].filter(Boolean).join(', ')
  return regiao || loja.address || null
}

/** "A partir de R$ 90,00" ou "Grátis" quando o serviço mais barato não cobra. */
export function textoAPartirDe(centavos: number): string {
  if (centavos <= 0) return 'Tem serviço grátis'
  const valor = (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  return `A partir de ${valor}`
}

/** Parâmetros para o Mapa abrir focado na loja. */
export function paramsMapaDaLoja(loja: Pick<LojaPerto, 'id' | 'name' | 'kind' | 'lat' | 'lng' | 'place_id' | 'phone' | 'address'>) {
  return {
    loja: loja.id,
    lat: String(loja.lat),
    lng: String(loja.lng),
    nome: loja.name,
    tipo: loja.kind,
    ...(loja.place_id ? { lugar: loja.place_id } : {}),
    ...(loja.phone ? { telefone: loja.phone } : {}),
    ...(loja.address ? { endereco: loja.address } : {}),
  }
}

/** Lê o foco que a aba Lojas manda para o Mapa; null se faltar algo ou vier lixo. */
export function lerFocoLoja(params: Record<string, string | string[] | undefined>): {
  lojaId: string
  lugarId: string | null
  nome: string
  categoria: CategoriaLugar
  lat: number
  lng: number
  telefone: string | null
  endereco: string | null
} | null {
  const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  const lojaId = um(params.loja)
  const lat = Number(um(params.lat))
  const lng = Number(um(params.lng))
  const nome = um(params.nome)
  if (!lojaId || !nome || !Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return {
    lojaId,
    lugarId: um(params.lugar) ?? null,
    nome,
    categoria: categoriaDaLoja(um(params.tipo) ?? ''),
    lat,
    lng,
    telefone: um(params.telefone) ?? null,
    endereco: um(params.endereco) ?? null,
  }
}
