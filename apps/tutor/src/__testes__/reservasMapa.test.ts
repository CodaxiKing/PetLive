import { describe, expect, it, vi } from 'vitest';
import { consultarOverpass, SERVIDORES_PADRAO, servidoresOverpass } from '../../../../supabase/functions/_shared/overpass';
import { estilosDoAmbiente } from '../mapa/estilosMapa';

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });

describe('servidores de reserva do Overpass', () => {
  it('usa a lista do ambiente, sem repetir, e cai no padrão quando vazia', () => {
    expect(servidoresOverpass('https://a.test/api, https://b.test/api', 'https://a.test/api')).toEqual(['https://a.test/api', 'https://b.test/api']);
    expect(servidoresOverpass(null, 'https://proprio.test/api')).toEqual(['https://proprio.test/api']);
    expect(servidoresOverpass('', undefined)).toEqual(SERVIDORES_PADRAO);
    expect(servidoresOverpass('http://inseguro.test', null)).toEqual(SERVIDORES_PADRAO);
  });

  it('tenta o próximo quando um falha, responde 502 ou volta incompleto', async () => {
    const buscar = vi.fn()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(json({}, 502))
      .mockResolvedValueOnce(json({ remark: 'runtime error: timeout', elements: [] }))
      .mockResolvedValueOnce(json({ elements: [{ id: 1 }] }));
    const servidores = ['https://1.test', 'https://2.test', 'https://3.test', 'https://4.test'];
    expect(await consultarOverpass(servidores, 'consulta', buscar as unknown as typeof fetch, [10])).toEqual([{ id: 1 }]);
    expect(buscar.mock.calls.map(([url]) => url)).toEqual(servidores);
  });

  it('falha só depois de todos', async () => {
    const buscar = vi.fn().mockResolvedValue(json({}, 503));
    await expect(consultarOverpass(['https://1.test', 'https://2.test'], 'q', buscar as unknown as typeof fetch, [10])).rejects.toThrow(/Provedor indisponível/);
    expect(buscar).toHaveBeenCalledTimes(2);
  });
});

describe('estilos de reserva do mapa de ruas', () => {
  it('OpenFreeMap primeiro e VersaTiles de reserva; o ambiente troca a lista', () => {
    expect(estilosDoAmbiente(undefined)).toEqual([
      'https://tiles.openfreemap.org/styles/liberty',
      'https://tiles.versatiles.org/assets/styles/colorful/style.json',
    ]);
    expect(estilosDoAmbiente(' https://meu.test/style.json , http://nao.test ')).toEqual(['https://meu.test/style.json']);
  });
});
