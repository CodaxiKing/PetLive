/** Capitais, para quem prefere não usar a localização do celular. */
export type Cidade = { nome: string; uf: string; lat: number; lng: number; fuso: string };

const SP = 'America/Sao_Paulo';
export const CIDADES: Cidade[] = [
  { nome: 'Aracaju', uf: 'SE', lat: -10.91, lng: -37.07, fuso: 'America/Maceio' },
  { nome: 'Belém', uf: 'PA', lat: -1.46, lng: -48.49, fuso: 'America/Belem' },
  { nome: 'Belo Horizonte', uf: 'MG', lat: -19.92, lng: -43.94, fuso: SP },
  { nome: 'Boa Vista', uf: 'RR', lat: 2.82, lng: -60.67, fuso: 'America/Boa_Vista' },
  { nome: 'Brasília', uf: 'DF', lat: -15.79, lng: -47.88, fuso: SP },
  { nome: 'Campo Grande', uf: 'MS', lat: -20.45, lng: -54.62, fuso: 'America/Campo_Grande' },
  { nome: 'Cuiabá', uf: 'MT', lat: -15.6, lng: -56.1, fuso: 'America/Cuiaba' },
  { nome: 'Curitiba', uf: 'PR', lat: -25.43, lng: -49.27, fuso: SP },
  { nome: 'Florianópolis', uf: 'SC', lat: -27.6, lng: -48.55, fuso: SP },
  { nome: 'Fortaleza', uf: 'CE', lat: -3.73, lng: -38.52, fuso: 'America/Fortaleza' },
  { nome: 'Goiânia', uf: 'GO', lat: -16.69, lng: -49.26, fuso: SP },
  { nome: 'João Pessoa', uf: 'PB', lat: -7.12, lng: -34.86, fuso: 'America/Fortaleza' },
  { nome: 'Macapá', uf: 'AP', lat: 0.03, lng: -51.07, fuso: 'America/Belem' },
  { nome: 'Maceió', uf: 'AL', lat: -9.65, lng: -35.74, fuso: 'America/Maceio' },
  { nome: 'Manaus', uf: 'AM', lat: -3.12, lng: -60.02, fuso: 'America/Manaus' },
  { nome: 'Natal', uf: 'RN', lat: -5.79, lng: -35.21, fuso: 'America/Fortaleza' },
  { nome: 'Palmas', uf: 'TO', lat: -10.18, lng: -48.33, fuso: 'America/Araguaina' },
  { nome: 'Porto Alegre', uf: 'RS', lat: -30.03, lng: -51.22, fuso: SP },
  { nome: 'Porto Velho', uf: 'RO', lat: -8.76, lng: -63.9, fuso: 'America/Porto_Velho' },
  { nome: 'Recife', uf: 'PE', lat: -8.05, lng: -34.9, fuso: 'America/Recife' },
  { nome: 'Rio Branco', uf: 'AC', lat: -9.97, lng: -67.81, fuso: 'America/Rio_Branco' },
  { nome: 'Rio de Janeiro', uf: 'RJ', lat: -22.91, lng: -43.2, fuso: SP },
  { nome: 'Salvador', uf: 'BA', lat: -12.97, lng: -38.5, fuso: 'America/Bahia' },
  { nome: 'São Luís', uf: 'MA', lat: -2.53, lng: -44.3, fuso: 'America/Fortaleza' },
  { nome: 'São Paulo', uf: 'SP', lat: -23.55, lng: -46.63, fuso: SP },
  { nome: 'Teresina', uf: 'PI', lat: -5.09, lng: -42.8, fuso: 'America/Fortaleza' },
  { nome: 'Vitória', uf: 'ES', lat: -20.32, lng: -40.34, fuso: SP },
];

const limpo = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

export function buscarCidades(texto: string): Cidade[] {
  const t = limpo(texto);
  return t ? CIDADES.filter((c) => limpo(`${c.nome} ${c.uf}`).includes(t)) : CIDADES;
}
