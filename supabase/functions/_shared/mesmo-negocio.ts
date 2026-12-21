/**
 * Dois nomes do mesmo comércio vindos de fontes diferentes ("Clínica Vet
 * Amigo" no PetLive e "Clínica Veterinária Amigo" no Google). Compara as
 * palavras que identificam o lugar, sem acento e sem as genéricas do ramo.
 * Cópia de apps/tutor/src/mapa/mesmoNegocio.ts (o app junta as listas com a
 * mesma regra); o teste do app confere as duas.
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

// --- Vínculo com o Google (só no servidor, usado por places-nearby) ---
// Liga lugares do Google aos lugares próprios do PetLive (lojas, indicações
// e destaques) com o mesmo nome a até 80 m, em qualquer categoria de
// serviço. Só o place_id fica guardado (os termos do Google permitem).
// Fica neste arquivo, sem import, para o app testar sem o Deno.

export type LugarComparavel = { id: string; nome: string; lat: number; lng: number; google_place_id?: string | null };

function distanciaM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** Pares novos lugar do PetLive -> place_id; cada lado entra no máximo uma vez, o mais perto primeiro. */
export function acharVinculos(google: LugarComparavel[], proprios: LugarComparavel[], limiteM = 80): { lugar_id: string; google_place_id: string }[] {
  const jaLigados = new Set(proprios.map((p) => p.google_place_id).filter(Boolean));
  const candidatos: { lugar_id: string; google_place_id: string; d: number }[] = [];
  for (const p of proprios) {
    if (p.google_place_id) continue;
    for (const g of google) {
      if (jaLigados.has(g.id)) continue;
      const d = distanciaM(p, g);
      if (d <= limiteM && mesmoNegocio(p.nome, g.nome)) candidatos.push({ lugar_id: p.id, google_place_id: g.id, d });
    }
  }
  const usados = new Set<string>();
  return candidatos.sort((a, b) => a.d - b.d).flatMap((c) => {
    if (usados.has(c.lugar_id) || usados.has(c.google_place_id)) return [];
    usados.add(c.lugar_id); usados.add(c.google_place_id);
    return [{ lugar_id: c.lugar_id, google_place_id: c.google_place_id }];
  });
}
