-- PetLive: eventos do funil do Premium (BUSINESS.md 14, conversão de grátis para Premium).
-- premium_bloqueio: o tutor tocou num recurso do Premium no plano grátis ({"origem": "pet"}).
-- paywall_visto: abriu a tela do Premium sem ser assinante ({"origem": "perfil"}).
-- premium_compra_iniciada / premium_compra_concluida: tocou em assinar e a loja confirmou
-- ({"origem": "pet", "teste": true}).
-- Aplicar antes de publicar o app que envia estes eventos: a fila vai em lote e
-- um evento fora da lista recusa o lote inteiro.

alter table public.eventos_uso drop constraint eventos_uso_evento_check;
alter table public.eventos_uso add constraint eventos_uso_evento_check check (evento in (
  'app_aberto',
  'lembrete_concluido',
  'sos_aberto',
  'sos_ligou',
  'sos_rota',
  'guia_aberto',
  'premium_bloqueio',
  'paywall_visto',
  'premium_compra_iniciada',
  'premium_compra_concluida'
));
