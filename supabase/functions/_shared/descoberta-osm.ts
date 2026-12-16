/** Conversão dos dados públicos; nenhuma informação de conta é enviada ao provedor. */
export type ElementoOSM = {
  type: string; id: number; lat?: number; lon?: number;
  center?: { lat: number; lon: number }; tags?: Record<string, string>;
};

export function validarRegiao(corpo: { lat?: unknown; lng?: unknown; raioKm?: unknown }) {
  const { lat, lng } = corpo;
  const raioKm = corpo.raioKm ?? 3;
  if (typeof lat !== 'number' || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
    typeof lng !== 'number' || !Number.isFinite(lng) || Math.abs(lng) > 180 ||
    typeof raioKm !== 'number' || !Number.isFinite(raioKm) || raioKm < 1 || raioKm > 10) {
    throw new Error('Região inválida. Use um raio entre 1 e 10 km.');
  }
  // Consulta uma região aproximada, compartilhada entre pessoas próximas.
  const centro = { lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100 };
  return { ...centro, raioKm: Math.ceil(raioKm), chave: `${centro.lat}:${centro.lng}:${Math.ceil(raioKm)}` };
}

export function consultaOSM(regiao: { lat: number; lng: number; raioKm: number }) {
  const perto = `(around:${(regiao.raioKm + 1) * 1000},${regiao.lat},${regiao.lng})`;
  return `[out:json][timeout:18];(nwr[amenity=veterinary]${perto};nwr[shop~"^(pet|pet_grooming)$"]${perto};nwr[amenity~"^(animal_boarding|animal_training)$"]${perto};nwr[leisure=dog_park]${perto};nwr[leisure=park][dog~"^(yes|leashed)$"]${perto};nwr[natural=beach][dog~"^(yes|leashed)$"]${perto};nwr[amenity~"^(restaurant|cafe)$"][dog~"^(yes|leashed)$"]${perto};nwr[tourism~"^(hotel|guest_house|camp_site)$"][dog~"^(yes|leashed)$"]${perto};);out center tags 1000;`;
}

export function converterOSM(elementos: ElementoOSM[]) {
  const vistos = new Set<string>();
  return elementos.flatMap((el) => {
    const t = el.tags ?? {};
    const nome = (t.name || t['name:pt'] || '').trim();
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const fonte_id = `${el.type}/${el.id}`;
    if (!['node', 'way', 'relation'].includes(el.type) || !Number.isSafeInteger(el.id) || !nome ||
      typeof lat !== 'number' || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
      typeof lng !== 'number' || !Number.isFinite(lng) || Math.abs(lng) > 180 || vistos.has(fonte_id)) return [];
    const aceitaCaes = ['yes', 'leashed'].includes(t.dog);
    const categoria = t.amenity === 'veterinary' ? 'clinica' : t.shop === 'pet_grooming' ? 'banho_tosa'
      : t.shop === 'pet' ? 'petshop' : t.amenity === 'animal_boarding' ? (/creche/i.test(nome) ? 'creche' : 'hotelzinho')
      : t.leisure === 'dog_park' || (t.leisure === 'park' && aceitaCaes) ? 'parque'
      : t.natural === 'beach' && aceitaCaes ? 'praia' : ['restaurant', 'cafe'].includes(t.amenity) && aceitaCaes ? 'restaurante'
      : ['hotel', 'guest_house', 'camp_site'].includes(t.tourism) && aceitaCaes ? 'hotel' : null;
    if (!categoria) return [];
    vistos.add(fonte_id);
    return [{ fonte: 'osm', fonte_id, osm_type: el.type, osm_id: el.id, nome: nome.slice(0, 250), categoria, lat, lng,
      endereco: t['addr:full'] || [t['addr:street'], t['addr:housenumber'], t['addr:suburb'], t['addr:city']].filter(Boolean).join(', ') || null,
      telefone: t.phone || t['contact:phone'] || t.mobile || null,
      website: t.website || t['contact:website'] || null, horario: t.opening_hours || null,
      aberto_24h: t.opening_hours === '24/7', aceita_caes: aceitaCaes ? true : null, area_caes: t.leisure === 'dog_park' }];
  });
}

/**
 * De onde vêm os lugares buscados ao vivo: Geoapify (plano grátis, precisa de
 * chave) e, se ele falhar ou não estiver configurado, servidores públicos do
 * Overpass. Os dois entregam dados do OpenStreetMap com o mesmo id, então o
 * mesmo lugar nunca vira duas linhas na tabela places.
 * Nenhuma informação da conta é enviada: só a região aproximada.
 */
type Regiao = { lat: number; lng: number; raioKm: number };
type Buscar = (url: string, init: RequestInit) => Promise<Response>;

export const URL_GEOAPIFY = 'https://api.geoapify.com/v2/places';
export const URLS_OVERPASS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

/** Cada 20 lugares devolvidos custam 1 crédito (3.000 por dia no plano grátis). */
const LIMITE_SERVICOS = 200;
const LIMITE_PET_FRIENDLY = 60;
const SERVICOS = ['pet.veterinary', 'pet.shop', 'pet.service', 'pet.animal_boarding', 'pet.dog_park'];
const PET_FRIENDLY = [
  'leisure.park', 'beach', 'catering.restaurant', 'catering.cafe',
  'accommodation.hotel', 'accommodation.guest_house', 'camping.camp_site',
];
const TIPOS: Record<string, string> = { n: 'node', w: 'way', r: 'relation' };

/** Volta do formato do Geoapify para o do OpenStreetMap (datasource.raw). */
export function elementosGeoapify(corpo: unknown): ElementoOSM[] {
  const features = (corpo as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) throw new Error('resposta sem lugares');
  return features.flatMap((feature) => {
    const p = feature?.properties;
    const bruto = p?.datasource?.raw;
    const type = TIPOS[String(bruto?.osm_type)];
    const id = Number(bruto?.osm_id);
    if (p?.datasource?.sourcename !== 'openstreetmap' || !type || !Number.isSafeInteger(id)) return [];
    // Número da casa e telefone podem vir como número no JSON.
    const tags = Object.fromEntries(
      Object.entries(bruto as Record<string, unknown>)
        .filter(([, valor]) => typeof valor === 'string' || typeof valor === 'number')
        .map(([chave, valor]) => [chave, String(valor)]),
    );
    return [{ type, id, lat: p.lat, lon: p.lon, tags }];
  });
}

async function consultarGeoapify(regiao: Regiao, chave: string, buscar: Buscar): Promise<ElementoOSM[]> {
  const pedir = async (categories: string[], limit: number, conditions?: string[]) => {
    const resposta = await buscar(URL_GEOAPIFY, {
      method: 'POST',
      // No cabeçalho, a chave não aparece em logs de endereço.
      headers: { 'Content-Type': 'application/json', 'x-api-key': chave },
      body: JSON.stringify({
        categories,
        ...(conditions ? { conditions } : {}),
        filter: { type: 'circle', lon: regiao.lng, lat: regiao.lat, radius: (regiao.raioKm + 1) * 1000 },
        bias: { type: 'proximity', lon: regiao.lng, lat: regiao.lat },
        limit,
        lang: 'pt',
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    return elementosGeoapify(await resposta.json());
  };
  const [servicos, petFriendly] = await Promise.allSettled([
    pedir(SERVICOS, LIMITE_SERVICOS),
    pedir(PET_FRIENDLY, LIMITE_PET_FRIENDLY, ['dogs']),
  ]);
  if (servicos.status === 'rejected') throw servicos.reason;
  // Sem os pet friendly a busca ainda vale: clínicas e petshops são o principal.
  return [...servicos.value, ...(petFriendly.status === 'fulfilled' ? petFriendly.value : [])];
}

async function consultarOverpass(regiao: Regiao, url: string, buscar: Buscar): Promise<ElementoOSM[]> {
  const resposta = await buscar(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'PetLive/1.0 (https://github.com/CodaxiKing/PetLive)',
    },
    body: new URLSearchParams({ data: consultaOSM(regiao) }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  // Com defeito, o Overpass responde 200 com uma página HTML: o json() recusa.
  const dados = await resposta.json();
  if (dados.remark || !Array.isArray(dados.elements)) throw new Error('consulta incompleta');
  return dados.elements;
}

/** Tenta um provedor por vez; só falha quando nenhum respondeu. */
export async function descobrirElementos(
  regiao: Regiao,
  opcoes: { chaveGeoapify?: string; urlOverpass?: string; buscar?: Buscar } = {},
): Promise<ElementoOSM[]> {
  const buscar = opcoes.buscar ?? fetch;
  const chave = opcoes.chaveGeoapify?.trim();
  const tentativas: { nome: string; consultar: () => Promise<ElementoOSM[]> }[] = [];
  if (chave) tentativas.push({ nome: 'geoapify', consultar: () => consultarGeoapify(regiao, chave, buscar) });
  const urls = new Set([...(opcoes.urlOverpass ? [opcoes.urlOverpass] : []), ...URLS_OVERPASS]);
  for (const url of urls) {
    tentativas.push({ nome: new URL(url).hostname, consultar: () => consultarOverpass(regiao, url, buscar) });
  }
  const falhas: string[] = [];
  for (const { nome, consultar } of tentativas) {
    try {
      return await consultar();
    } catch (erro) {
      const falha = `${nome}: ${erro instanceof Error ? erro.message : 'falha'}`;
      falhas.push(falha);
      console.warn('[discover-places]', falha);
    }
  }
  throw new Error(`Nenhum provedor respondeu (${falhas.join('; ')}).`);
}
