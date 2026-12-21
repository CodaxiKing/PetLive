import { supabase } from '../lib/supabase';
import { descobrirLugares, distanciaKm, reunirLugares } from './descoberta';
import { buildTemMapaGoogle } from './mapaGoogle';

/**
 * Lugares do mapa (BUSINESS.md 5.15). Duas fontes:
 * - 'osm' (padrão): tabela places, de dados abertos e grátis: OpenStreetMap
 *   e Overture Maps (scripts/importar-lugares.py).
 * - 'google': funções places-nearby e place-details (chave só no servidor,
 *   limite diário por usuário). Exige o mapa do Google na tela (termos do
 *   Google), então só liga com EXPO_PUBLIC_LUGARES_FONTE=google.
 */
export const FONTE_LUGARES: 'google' | 'osm' =
  process.env.EXPO_PUBLIC_LUGARES_FONTE === 'google' ? 'google' : 'osm';

/**
 * Trava dos termos do Google: o conteúdo do Places só aparece sobre o mapa
 * do Google. Uma OTA com a fonte 'google' num binário sem a chave do Maps
 * SDK desenharia o mapa do OpenStreetMap, então ali tudo segue nos dados
 * abertos.
 */
export const MAPA_GOOGLE = FONTE_LUGARES === 'google' && buildTemMapaGoogle();

/** Categorias do mapa (batem com places.categoria no banco e com o Google). */
export type CategoriaLugar =
  | 'clinica'
  | 'banho_tosa'
  | 'petshop'
  | 'creche'
  | 'hotelzinho'
  | CategoriaPetFriendly;

/** Categorias pet friendly nas fontes públicas e no Google. */
export type CategoriaPetFriendly = 'parque' | 'praia' | 'restaurante' | 'hotel';

export const CATEGORIAS_PET_FRIENDLY: CategoriaPetFriendly[] = ['parque', 'praia', 'restaurante', 'hotel'];

export type FotoLugar = { nome: string; autores: { nome: string; uri: string | null }[] };

export type Lugar = {
  id: string;
  nome: string;
  categoria: CategoriaLugar;
  endereco: string | null;
  telefone: string | null;
  /** Horário: texto do OSM ("Mo-Fr 08:00-22:00") ou linhas do Google. */
  horario: string | null;
  website: string | null;
  lat: number;
  lng: number;
  aberto_24h: boolean;
  /** Só na consulta por perto; a ficha busca direto na tabela places. */
  distancia_km?: number;
  /** Google: nota, se está aberto agora e fotos (com atribuição). */
  nota?: number | null;
  avaliacoes?: number | null;
  aberto_agora?: boolean | null;
  fotos?: FotoLugar[];
  /** Link do lugar no Google Maps (o Google exige oferecer). */
  google_maps?: string | null;
  /** De onde veio: Google, OpenStreetMap, Overture Maps ou indicação de tutor. */
  fonte?: 'google' | 'osm' | 'overture' | 'tutor';
  /** Pet friendly: o Google diz que aceita cães; parque com área para cães. */
  aceita_caes?: boolean | null;
  /** Indicação de tutor: o lugar também aceita gatos. */
  aceita_gatos?: boolean | null;
  area_caes?: boolean;
  /** Lugar do PetLive já ligado ao lugar dele no Google (place_id). */
  google_place_id?: string | null;
  /**
   * O mesmo comércio com outros ramos (petshop que também faz banho e tosa):
   * vira um pin só, com o ícone combinado, em vez de um pin por ramo.
   */
  outras_categorias?: CategoriaLugar[];
};

/** Todos os ramos do lugar, o principal primeiro. */
export function categoriasDoLugar(lugar: Pick<Lugar, 'categoria' | 'outras_categorias'>): CategoriaLugar[] {
  return [lugar.categoria, ...(lugar.outras_categorias ?? []).filter((c) => c !== lugar.categoria)];
}

export { ROTULO_CATEGORIA } from './categorias';

/** Cores dos pins por categoria (protótipo Mapa). */
export const COR_CATEGORIA: Record<CategoriaLugar, string> = {
  clinica: '#CFE8FB',
  banho_tosa: '#D8F2E3',
  petshop: '#EADCFB',
  creche: '#FFF0C9',
  hotelzinho: '#FDE0E6',
  // Pet friendly: as cores das miniaturas do protótipo PetFriendly.
  parque: '#CFE8FB',
  praia: '#D8F2E3',
  restaurante: '#FFF0C9',
  hotel: '#EADCFB',
};

/** Centro de reserva (Rio de Janeiro) enquanto a localização não chega. */
export const CENTRO_PADRAO = { lat: -22.9068, lng: -43.1729 };

/** Erro de uma função de lugares, com o código que ela devolve. */
async function chamarFuncao<T>(nome: string, corpo: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(nome, { body: corpo });
  // Sem internet: a mensagem reconhecível leva o mapa à cópia offline.
  if (error?.name === 'FunctionsFetchError') throw new Error('Network request failed: não foi possível consultar os lugares.');
  if (error) {
    // FunctionsHttpError traz a resposta; o corpo diz o motivo (sem_chave, limite...).
    const contexto = (error as { context?: Response }).context;
    const detalhe = contexto ? await contexto.json().catch(() => null) : null;
    const erro = new Error(detalhe?.mensagem ?? error.message) as Error & { codigo?: string };
    erro.codigo = detalhe?.erro;
    throw erro;
  }
  return data as T;
}

/** Sem chave do Google no servidor: usa o OpenStreetMap até a próxima abertura. */
let googleIndisponivel = false;

const usarGoogle = () => MAPA_GOOGLE && !googleIndisponivel;

type LugarGoogle = {
  id: string;
  nome: string;
  categoria: CategoriaLugar | '24h';
  lat: number;
  lng: number;
  nota: number | null;
  aberto_agora: boolean | null;
  aceita_caes?: boolean | null;
  area_caes?: boolean;
  distancia_km: number;
};

/**
 * Modo Google: lojas aprovadas, indicações de tutores e destaques pagos da
 * base do PetLive, que o Places não conhece. Vão primeiro na junção, então
 * um lugar repetido (mesmo nome e categoria a menos de 50 m) fica com a
 * versão do PetLive, que leva à loja e carrega o destaque. Falha aqui não
 * derruba a lista do Google.
 */
async function buscarProprios(opcoes: { lat: number; lng: number; categoria?: CategoriaLugar | null; busca?: string | null; aberto24h?: boolean | null; raioKm?: number }, grupo: 'servicos' | 'pet_friendly'): Promise<Lugar[]> {
  const { data, error } = await supabase.rpc('lugares_proprios_por_perto', {
    p_lat: opcoes.lat,
    p_lng: opcoes.lng,
    p_categoria: opcoes.aberto24h ? 'clinica' : (opcoes.categoria ?? null),
    p_busca: opcoes.busca?.trim() || null,
    p_raio_km: opcoes.raioKm ?? 5,
    p_aberto_24h: opcoes.aberto24h ? true : null,
    p_grupo: grupo,
  });
  if (error) return [];
  return (data ?? []) as Lugar[];
}

/** Serviços que o Google não tem como tipo: só por busca de texto, que é cara. */
const SERVICOS_SEM_TIPO_NO_GOOGLE: CategoriaLugar[] = ['banho_tosa', 'creche', 'hotelzinho'];

/**
 * "Todos" no modo Google: banho e tosa, creches e hotelzinhos saem da base
 * do PetLive (dados abertos importados), sem gastar buscas de texto do
 * Google. O crédito do OpenStreetMap aparece no mapa quando eles entram.
 */
async function servicosSemTipoNoGoogle(opcoes: { lat: number; lng: number; busca?: string | null; raioKm?: number }): Promise<Lugar[]> {
  const { data, error } = await supabase.rpc('lugares_por_perto', {
    p_lat: opcoes.lat,
    p_lng: opcoes.lng,
    p_categoria: null,
    p_busca: opcoes.busca?.trim() || null,
    p_aberto_24h: null,
    p_raio_km: opcoes.raioKm ?? 5,
    p_grupo: 'servicos',
    p_limite: 200,
  });
  if (error) return [];
  return ((data ?? []) as Lugar[]).filter((l) => SERVICOS_SEM_TIPO_NO_GOOGLE.includes(l.categoria));
}

/**
 * Junta o PetLive com o Google: o lugar do Google já ligado a um lugar do
 * PetLive (google_place_id) sai, mesmo em outra categoria; o resto passa
 * pela comparação de nome e distância de reunirLugares. O PetLive vem
 * primeiro, então fica a versão dele (loja, destaque).
 */
export function juntarComGoogle(petlive: Lugar[][], doGoogle: Lugar[]): Lugar[] {
  const ligados = new Set(petlive.flat().map((l) => l.google_place_id).filter((id): id is string => Boolean(id)));
  return reunirLugares([...petlive, doGoogle.filter((l) => !ligados.has(l.id))]);
}

function deGoogle(l: LugarGoogle, aberto24h = false): Lugar {
  return {
    id: l.id,
    nome: l.nome,
    categoria: l.categoria === '24h' ? 'clinica' : l.categoria,
    endereco: null,
    telefone: null,
    horario: null,
    website: null,
    lat: l.lat,
    lng: l.lng,
    aberto_24h: aberto24h || l.categoria === '24h',
    distancia_km: l.distancia_km,
    nota: l.nota,
    aberto_agora: l.aberto_agora,
    aceita_caes: l.aceita_caes ?? null,
    area_caes: l.area_caes ?? false,
    fonte: 'google',
  };
}

/**
 * Lugares pet por perto de um ponto: filtro de tipo, busca por nome, 24h e
 * raio, ordenados pela distância.
 */
export async function buscarLugares(opcoes: {
  lat: number;
  lng: number;
  categoria?: CategoriaLugar | null;
  busca?: string | null;
  aberto24h?: boolean | null;
  raioKm?: number;
  incluirPetFriendly?: boolean;
  aoCarregar?: (lugares: Lugar[]) => void;
}): Promise<Lugar[]> {
  if (opcoes.incluirPetFriendly && !opcoes.categoria && !opcoes.aberto24h && !usarGoogle()) {
    const termo = opcoes.busca?.trim().toLocaleLowerCase('pt-BR');
    const filtrar = (lista: Lugar[]) => lista.filter((lugar) => !termo || lugar.nome.toLocaleLowerCase('pt-BR').includes(termo));
    const publicar = (lista: Lugar[]) => {
      const visiveis = filtrar(lista);
      if (visiveis.length) opcoes.aoCarregar?.(visiveis);
    };
    const resultados = await Promise.allSettled([
      buscarLugares({ ...opcoes, incluirPetFriendly: false, aoCarregar: publicar }).then((lista) => { publicar(lista); return lista; }),
      buscarPetFriendly(opcoes, opcoes.raioKm ?? 5, publicar).then((lista) => { publicar(lista); return lista; }),
    ]);
    const listas = resultados.flatMap((resultado) => resultado.status === 'fulfilled' ? [resultado.value] : []);
    if (!listas.some((lista) => lista.length > 0)) {
      const falha = resultados.find((resultado) => resultado.status === 'rejected');
      if (falha?.status === 'rejected') throw falha.reason;
    }
    return filtrar(reunirLugares(listas));
  }
  if (usarGoogle()) {
    // "Todos" custa 1 busca do Google (clínicas e petshops). O pet friendly
    // do Google fica na tela Pet friendly; aqui entram só os do PetLive.
    const todos = !opcoes.categoria && !opcoes.aberto24h;
    const petlive = Promise.all([
      buscarProprios(opcoes, 'servicos').catch(() => [] as Lugar[]),
      todos && opcoes.incluirPetFriendly ? buscarProprios(opcoes, 'pet_friendly').catch(() => [] as Lugar[]) : Promise.resolve([] as Lugar[]),
      todos ? servicosSemTipoNoGoogle(opcoes).catch(() => [] as Lugar[]) : Promise.resolve([] as Lugar[]),
    ]);
    try {
      const categoria = opcoes.aberto24h ? '24h' : (opcoes.categoria ?? 'todos');
      const { lugares } = await chamarFuncao<{ lugares: LugarGoogle[] }>('places-nearby', {
        lat: opcoes.lat,
        lng: opcoes.lng,
        categoria,
        raioKm: opcoes.raioKm ?? 5,
      });
      const termo = opcoes.busca?.trim().toLowerCase();
      const doGoogle = lugares
        .map((l) => deGoogle(l, Boolean(opcoes.aberto24h)))
        .filter((l) => !termo || l.nome.toLowerCase().includes(termo));
      const [proprios, petFriendly, semTipo] = await petlive;
      return juntarComGoogle([proprios, petFriendly, semTipo], doGoogle);
    } catch (e) {
      if ((e as { codigo?: string }).codigo !== 'sem_chave') throw e;
      googleIndisponivel = true;
      return buscarLugares(opcoes);
    }
  }

  return buscarDadosAbertos(opcoes);
}

async function buscarDadosAbertos(opcoes: { lat: number; lng: number; categoria?: CategoriaLugar | null; busca?: string | null; aberto24h?: boolean | null; raioKm?: number; aoCarregar?: (lugares: Lugar[]) => void }, petFriendly = false): Promise<Lugar[]> {
  const raio = opcoes.raioKm ?? 10;
  const termo = opcoes.busca?.trim().toLocaleLowerCase('pt-BR');
  const filtrarPublicos = (lista: Lugar[]) => lista.map((lugar) => ({ ...lugar, distancia_km: distanciaKm(opcoes, lugar) })).filter((lugar) =>
    Number.isFinite(lugar.distancia_km) && lugar.distancia_km <= raio &&
    (opcoes.categoria ? lugar.categoria === opcoes.categoria : CATEGORIAS_PET_FRIENDLY.includes(lugar.categoria as CategoriaPetFriendly) === petFriendly) &&
    (opcoes.aberto24h == null || lugar.aberto_24h === opcoes.aberto24h) &&
    (!termo || lugar.nome.toLocaleLowerCase('pt-BR').includes(termo)));
  const [banco, descoberta] = await Promise.allSettled([
    supabase.rpc('lugares_por_perto', {
    p_lat: opcoes.lat,
    p_lng: opcoes.lng,
    p_categoria: opcoes.categoria ?? null,
    p_busca: opcoes.busca?.trim() || null,
    p_aberto_24h: opcoes.aberto24h ?? null,
    p_raio_km: raio,
    p_grupo: petFriendly ? 'pet_friendly' : 'servicos',
    p_limite: 200,
    }).then((resultado) => {
      if (!resultado.error && resultado.data?.length) opcoes.aoCarregar?.(resultado.data as Lugar[]);
      return resultado;
    }),
    descobrirLugares(opcoes, raio).then((lista) => {
      const visiveis = filtrarPublicos(lista);
      if (visiveis.length) opcoes.aoCarregar?.(visiveis);
      return lista;
    }),
  ]);
  const data = banco.status === 'fulfilled' && !banco.value.error ? (banco.value.data ?? []) as Lugar[] : [];
  const publicos = descoberta.status === 'fulfilled' ? descoberta.value : [];
  const filtrados = filtrarPublicos(publicos);
  if (descoberta.status === 'rejected' && data.length === 0) throw descoberta.reason;
  if (publicos.length === 0) {
    if (banco.status === 'rejected') throw banco.reason;
    if (banco.value.error) throw new Error(banco.value.error.message);
  }
  return reunirLugares([filtrados, data]);
}

/**
 * Pet friendly por perto (5.19): parques, praias, restaurantes e hotéis.
 * Nos dados abertos é a tabela places (grupo pet_friendly); no Google, uma
 * busca por categoria, juntas pela distância.
 */
export async function buscarPetFriendly(posicao: { lat: number; lng: number }, raioKm = 5, aoCarregar?: (lugares: Lugar[]) => void): Promise<Lugar[]> {
  if (!usarGoogle()) {
    return buscarDadosAbertos({ ...posicao, raioKm, aoCarregar }, true);
  }
  const proprios = buscarProprios({ ...posicao, raioKm }, 'pet_friendly').catch(() => [] as Lugar[]);
  try {
    const listas = await Promise.all(
      CATEGORIAS_PET_FRIENDLY.map((categoria) =>
        chamarFuncao<{ lugares: LugarGoogle[] }>('places-nearby', { lat: posicao.lat, lng: posicao.lng, categoria, raioKm }),
      ),
    );
    // Um lugar pode vir em duas categorias (parque na praia): fica a primeira.
    const vistos = new Set<string>();
    const doGoogle = listas
      .flatMap(({ lugares }) => lugares.map((l) => deGoogle(l)))
      .filter((l) => !vistos.has(l.id) && Boolean(vistos.add(l.id)));
    return juntarComGoogle([await proprios], doGoogle);
  } catch (e) {
    if ((e as { codigo?: string }).codigo !== 'sem_chave') throw e;
    googleIndisponivel = true;
    return buscarPetFriendly(posicao, raioKm, aoCarregar);
  }
}

/** Selo verde do pet friendly: o que a fonte informa sobre aceitar pets. */
export function seloPetFriendly(lugar: Lugar): string | null {
  if (lugar.area_caes) return 'Área para cães';
  if (lugar.aceita_caes && lugar.aceita_gatos) return 'Aceita cães e gatos';
  if (lugar.aceita_caes) return 'Aceita cães';
  if (lugar.aceita_gatos) return 'Aceita gatos';
  // Restaurantes e hotéis vêm da busca "pet friendly" mesmo sem o campo.
  if (lugar.categoria === 'restaurante' || lugar.categoria === 'hotel') return 'Pet friendly';
  return null;
}

/** O id do OSM é um uuid; o do Google, um place_id. */
export const ehIdGoogle = (id: string) => !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id);

type DetalheGoogle = {
  id: string;
  nome: string;
  lat: number | null;
  lng: number | null;
  endereco: string | null;
  telefone: string | null;
  horario: string[] | null;
  aberto_agora: boolean | null;
  website: string | null;
  nota: number | null;
  avaliacoes: number | null;
  google_maps: string | null;
  fotos: FotoLugar[];
};

/** Ficha do lugar: detalhe do Google sob demanda, ou a linha do OSM. */
export async function lugarPorId(id: string, categoria?: CategoriaLugar): Promise<Lugar | null> {
  if (ehIdGoogle(id)) {
    const { lugar } = await chamarFuncao<{ lugar: DetalheGoogle }>('place-details', { placeId: id });
    const horario = lugar.horario?.join('\n') ?? null;
    return {
      id: lugar.id,
      nome: lugar.nome,
      categoria: categoria ?? 'clinica',
      endereco: lugar.endereco,
      telefone: lugar.telefone,
      horario,
      website: lugar.website,
      lat: lugar.lat ?? CENTRO_PADRAO.lat,
      lng: lugar.lng ?? CENTRO_PADRAO.lng,
      aberto_24h: /24 horas/i.test(horario ?? ''),
      nota: lugar.nota,
      avaliacoes: lugar.avaliacoes,
      aberto_agora: lugar.aberto_agora,
      fotos: lugar.fotos,
      google_maps: lugar.google_maps,
      fonte: 'google',
    };
  }

  const { data, error } = await supabase
    .from('places')
    .select('id, nome, categoria, endereco, telefone, horario, website, lat, lng, aberto_24h, aceita_caes, aceita_gatos, area_caes, fonte')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return data as Lugar;
}

/** Endereço de uma foto do Google (carregada sob demanda, 5.15). */
export async function enderecoDaFoto(nome: string, larguraPx: number): Promise<string> {
  const { uri } = await chamarFuncao<{ uri: string }>('place-photo', { nome, larguraPx });
  return uri;
}

/** "850 m" / "1,5 km" no padrão pt-BR; null quando não há distância. */
export function formatarDistancia(km?: number): string | null {
  if (km === undefined || Number.isNaN(km)) return null;
  if (km < 1) return `${Math.max(1, Math.round(km * 1000))} m`;
  return `${km.toFixed(1).replace('.', ',')} km`;
}

/** Resumo ao lado da distância no card: "Aberto 24h", "Aberto agora" ou o horário. */
export function resumoStatus(lugar: Lugar): string | null {
  if (lugar.aberto_24h) return 'Aberto 24h';
  if (lugar.aberto_agora === true) return 'Aberto agora';
  if (lugar.aberto_agora === false) return 'Fechado agora';
  return lugar.horario ?? null;
}

/**
 * SOS pelo Google (função nearest-emergency) com o telefone da ficha, que a
 * busca por proximidade não traz. Null = Google indisponível: o SOS segue
 * com a outra fonte.
 */
export async function clinicaEmergenciaGoogle(posicao: {
  lat: number;
  lng: number;
}): Promise<{ lugar: Lugar; confirmada24h: boolean } | null> {
  if (!usarGoogle()) return null;
  try {
    const { clinica, confirmada24h } = await chamarFuncao<{ clinica: LugarGoogle | null; confirmada24h: boolean }>(
      'nearest-emergency',
      posicao,
    );
    if (!clinica) return null;
    const basico = deGoogle(clinica, confirmada24h);
    const ficha = await lugarPorId(clinica.id, 'clinica').catch(() => null);
    const lugar = ficha
      ? { ...ficha, distancia_km: basico.distancia_km, aberto_24h: confirmada24h || ficha.aberto_24h }
      : basico;
    return { lugar, confirmada24h };
  } catch (e) {
    if ((e as { codigo?: string }).codigo === 'sem_chave') googleIndisponivel = true;
    return null;
  }
}

/** Favorito do Google: só nome, posição e endereço (campos básicos, mais baratos). */
export async function lugarSalvoGoogle(placeId: string): Promise<Lugar | null> {
  if (!MAPA_GOOGLE) return null;
  try {
    const { lugar } = await chamarFuncao<{ lugar: DetalheGoogle }>('place-details', { placeId, basico: true });
    if (lugar.lat === null || lugar.lng === null) return null;
    return {
      id: lugar.id,
      nome: lugar.nome,
      categoria: 'clinica',
      endereco: lugar.endereco,
      telefone: null,
      horario: null,
      website: null,
      lat: lugar.lat,
      lng: lugar.lng,
      aberto_24h: false,
      fonte: 'google',
    };
  } catch {
    return null;
  }
}
