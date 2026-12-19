/**
 * Dois nomes do mesmo comércio vindos de fontes diferentes ("Clínica Vet
 * Amigo" no PetLive e "Clínica Veterinária Amigo" no Google). Compara as
 * palavras que identificam o lugar, sem acento e sem as genéricas do ramo.
 * Cópia em supabase/functions/_shared/mesmo-negocio.ts (o servidor liga os
 * lugares ao Google com a mesma regra); o teste confere as duas.
 */
const GENERICAS = new Set([
  'a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'para', 'pra', 'the',
  'clinica', 'clinicas', 'veterinaria', 'veterinario', 'veterinarios', 'vet', 'vets', 'hospital', 'hosp',
  'centro', 'medico', 'medica', 'pet', 'pets', 'shop', 'petshop', 'store', 'loja', 'casa', 'banho', 'tosa',
  'creche', 'hotel', 'hotelzinho', 'hospedagem', 'canil', 'gatil', 'dog', 'dogs', 'cat', 'cats', 'cao', 'caes',
  'gato', 'gatos', 'animal', 'animais', 'ltda', 'me', 'eireli', 'sa', 'unidade', 'filial',
]);

export function normalizarNome(nome: string): string {
  return nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function palavrasDoNome(nome: string): string[] {
  return normalizarNome(nome).split(' ').filter((p) => p.length >= 2 && !GENERICAS.has(p));
}

export function mesmoNegocio(a: string, b: string): boolean {
  const [na, nb] = [normalizarNome(a).replace(/ /g, ''), normalizarNome(b).replace(/ /g, '')];
  if (!na || !nb) return false;
  if (na === nb) return true;
  const [pa, pb] = [new Set(palavrasDoNome(a)), new Set(palavrasDoNome(b))];
  // Só palavras genéricas ("Pet Shop", "Clínica Veterinária"): não dá para afirmar.
  if (!pa.size || !pb.size) return false;
  const [menor, maior] = pa.size <= pb.size ? [pa, pb] : [pb, pa];
  // Todas as palavras próprias do nome mais curto aparecem no outro.
  return [...menor].every((p) => maior.has(p));
}
