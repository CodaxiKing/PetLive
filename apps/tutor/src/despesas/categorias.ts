/** Categorias de despesa e formatação: puro, sem rede (usado em telas e testes). */
export type Categoria =
  | 'racao' | 'veterinario' | 'banho_tosa' | 'remedios' | 'acessorios' | 'hotel_creche'
  | 'suplementos' | 'exames' | 'vacinas' | 'plano_saude' | 'brinquedos' | 'outros'

export const CATEGORIAS: { valor: Categoria; rotulo: string; cor: string }[] = [
  { valor: 'racao', rotulo: 'Ração', cor: '#9AD6F8' },
  { valor: 'veterinario', rotulo: 'Veterinário', cor: '#FDE0E6' },
  { valor: 'banho_tosa', rotulo: 'Banho e tosa', cor: '#FFE9A8' },
  { valor: 'remedios', rotulo: 'Remédios', cor: '#E4D3FA' },
  { valor: 'acessorios', rotulo: 'Acessórios', cor: '#FFD3B5' },
  { valor: 'hotel_creche', rotulo: 'Hotel e creche', cor: '#C9E7F5' },
  { valor: 'suplementos', rotulo: 'Suplementos', cor: '#BFE8D0' },
  { valor: 'exames', rotulo: 'Exames', cor: '#F9C8D9' },
  { valor: 'vacinas', rotulo: 'Vacinas', cor: '#B8C7F5' },
  { valor: 'plano_saude', rotulo: 'Plano de saúde', cor: '#F7D9A0' },
  { valor: 'brinquedos', rotulo: 'Brinquedos', cor: '#F5B8E8' },
  { valor: 'outros', rotulo: 'Outros', cor: '#D2EFDD' },
]

export const ROTULO_CATEGORIA = Object.fromEntries(CATEGORIAS.map((c) => [c.valor, c.rotulo])) as Record<Categoria, string>

/** 12345 -> "R$ 123,45". */
export function reais(centavos: number): string {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** "2026-11" do mês, para agrupar. */
export function chaveMes(dataIso: string): string {
  return dataIso.slice(0, 7)
}
