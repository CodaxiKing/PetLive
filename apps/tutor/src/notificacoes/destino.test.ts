import { describe, expect, it } from 'vitest';
import { destinoNotificacao, painelDaLoja } from './destino';

describe('destino de notificação', () => {
  it('aceita as rotas dos lembretes, doses e fichas', () => {
    for (const url of ['/lembretes', '/pet/123-abc/medicamentos', '/pet/123-abc/compartilhar']) {
      expect(destinoNotificacao({ url })).toBe(url);
    }
  });
  it('recusa URL externa, caminho ambíguo, objeto ou conteúdo inválido', () => {
    for (const url of ['https://exemplo.com', '//exemplo.com', '/\\exemplo.com', '/pet/../login', '/pet/%2f', '/pet\n', {}, null]) {
      expect(destinoNotificacao({ url })).toBeNull();
    }
    expect(destinoNotificacao({})).toBeNull();
  });
  it('avisos da loja abrem o painel do site; os do tutor ficam no app', () => {
    expect(painelDaLoja('/loja-painel/pedido/123-abc')).toBe('https://petlive.app/lojista/solicitacoes');
    expect(painelDaLoja('/loja-painel/emergencia/123')).toBe('https://petlive.app/lojista/emergencias');
    expect(painelDaLoja('/loja-painel/produto/123')).toBe('https://petlive.app/lojista/catalogo');
    expect(painelDaLoja('/loja-painel/avaliacoes')).toBe('https://petlive.app/lojista');
    for (const doApp of ['/pedidos/123', '/loja/123', '/loja-painelzinho/pedido', '/sos/a-caminho/1']) expect(painelDaLoja(doApp)).toBeNull();
  });
});
