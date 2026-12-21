import { describe, expect, it, vi } from 'vitest';
import { mesmoNegocio } from '../mapa/mesmoNegocio';
import { acharVinculos, mesmoNegocio as mesmoNegocioServidor } from '../../../../supabase/functions/_shared/mesmo-negocio';
import { reunirLugares } from '../mapa/descoberta';
import type { Lugar } from '../mapa/lugares';

vi.mock('../lib/supabase', () => ({ supabase: {} }));
vi.mock('../mapa/mapaGoogle', () => ({ buildTemMapaGoogle: () => true }));

const CASOS: [string, string, boolean][] = [
  ['Clínica Vet Amigo', 'Clínica Veterinária Amigo', true],
  ['Pet Shop Amigo', 'PetShop Amigo', true],
  ['Amigo', 'Clínica Veterinária Amigo Fiel', true],
  ['Hospital Veterinário São Francisco', 'São Francisco Hospital Vet', true],
  ['Clínica Amigo', 'Clínica Bicho Feliz', false],
  ['Pet Shop', 'Pet Shop', true],
  ['Pet Shop', 'Pet Center Plus', false],
  ['Banho e Tosa Rex', 'Rex Banho & Tosa', true],
  ['Amigo Fiel', 'Amigo Leal', false],
];

const lugar = (id: string, nome: string, extra: Partial<Lugar> = {}): Lugar => ({
  id, nome, categoria: 'clinica', endereco: null, telefone: null, horario: null, website: null,
  lat: -22.9, lng: -43.2, aberto_24h: false, distancia_km: 0.1, ...extra,
});

describe('mesmo negócio em fontes diferentes', () => {
  it.each(CASOS)('%s x %s', (a, b, esperado) => {
    expect(mesmoNegocio(a, b)).toBe(esperado);
    expect(mesmoNegocio(b, a)).toBe(esperado);
    // A cópia do servidor (vínculo com o Google) segue a mesma regra.
    expect(mesmoNegocioServidor(a, b)).toBe(esperado);
  });

  it('junta nomes diferentes do mesmo comércio e mantém lojas distintas lado a lado', () => {
    const doPetLive = lugar('5a000000-0000-4000-8000-000000000001', 'Clínica Vet Amigo');
    const doGoogle = lugar('ChIJ-amigo', 'Clínica Veterinária Amigo', { lat: -22.9002, fonte: 'google' });
    const vizinha = lugar('ChIJ-feliz', 'Clínica Bicho Feliz', { lat: -22.9001, fonte: 'google' });
    expect(reunirLugares([[doPetLive], [doGoogle, vizinha]]).map((l) => l.id)).toEqual([doPetLive.id, vizinha.id]);
  });

  it('o servidor liga cada lugar do PetLive a um só lugar do Google, o mais perto', () => {
    const proprios = [
      { id: 'p1', nome: 'Clínica Vet Amigo', lat: -22.9, lng: -43.2 },
      { id: 'p2', nome: 'Rex Banho e Tosa', lat: -22.91, lng: -43.2 },
      { id: 'p3', nome: 'Já ligado', lat: -22.92, lng: -43.2, google_place_id: 'ChIJ-ja' },
    ];
    const google = [
      { id: 'ChIJ-longe', nome: 'Clínica Veterinária Amigo', lat: -22.9006, lng: -43.2 },
      { id: 'ChIJ-perto', nome: 'Amigo Clínica Veterinária', lat: -22.9002, lng: -43.2 },
      { id: 'ChIJ-rex', nome: 'Pet Shop Rex', lat: -22.9103, lng: -43.2 },
      { id: 'ChIJ-ja', nome: 'Já ligado', lat: -22.92, lng: -43.2 },
    ];
    expect(acharVinculos(google, proprios)).toEqual([
      { lugar_id: 'p1', google_place_id: 'ChIJ-perto' },
      // Outra categoria no Google (petshop), mesmo comércio: liga também.
      { lugar_id: 'p2', google_place_id: 'ChIJ-rex' },
    ]);
  });
});

describe('junção com o Google pelo vínculo', () => {
  it('esconde o pin do Google ligado ao lugar do PetLive, mesmo em outra categoria', async () => {
    const { juntarComGoogle } = await import('../mapa/lugares');
    const loja = lugar('5a000000-0000-4000-8000-000000000002', 'Rex', { categoria: 'banho_tosa', google_place_id: 'ChIJ-rex' });
    const doGoogle = [
      lugar('ChIJ-rex', 'Pet Shop do Rex Ltda', { categoria: 'petshop', fonte: 'google', distancia_km: 0.05 }),
      lugar('ChIJ-outro', 'Outro Pet', { categoria: 'petshop', fonte: 'google', distancia_km: 0.2 }),
    ];
    expect(juntarComGoogle([[loja]], doGoogle).map((l) => l.id)).toEqual([loja.id, 'ChIJ-outro']);
  });
});
