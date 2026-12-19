import { describe, expect, it } from 'vitest';
import { estilosDoAmbiente } from '../mapa/estilosMapa';

describe('estilos de reserva do mapa de ruas', () => {
  it('OpenFreeMap primeiro e VersaTiles de reserva; o ambiente troca a lista', () => {
    expect(estilosDoAmbiente(undefined)).toEqual([
      'https://tiles.openfreemap.org/styles/liberty',
      'https://tiles.versatiles.org/assets/styles/colorful/style.json',
    ]);
    expect(estilosDoAmbiente(' https://meu.test/style.json , http://nao.test ')).toEqual(['https://meu.test/style.json']);
  });
});
