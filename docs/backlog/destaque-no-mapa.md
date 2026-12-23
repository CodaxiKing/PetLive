# Plano: destaque no mapa

## Compra do destaque no mapa pelo lojista

**Situação hoje.** O destaque pago já aparece para o tutor: coroa animada no pin
e selo "Destaque pago" na ficha. Ele vale no modo aberto e no modo Google, pelo
vínculo `places.google_place_id`. O que existe:

- tabela `lugares_destaques_pagos` (`lugar_id`, `pagamento_ref`,
  `pagamento_confirmado_em`, `inicio_em`, `fim_em`, `status`), gravada só com a
  chave de serviço;
- RPC `destaques_lugares`, que devolve os destaques em vigor pelo id do PetLive
  ou do Google;
- Pix pelo Asaas no app (`create-pix-charge` e `pix-webhook`), que dá para
  reaproveitar.

**O que falta.** Não há tela, cobrança nem confirmação. Hoje o destaque só entra
gravado à mão no banco.

### Etapas

1. **Planos de destaque** (admin)
   - Tabela `planos_destaque`: nome, dias, preço em centavos, raio ou cidade,
     ativo.
   - Tela no painel admin para criar, editar e desativar planos.
2. **Pré-requisitos da loja**
   - O destaque só pode ser comprado por uma loja `aprovada` com `place_id`
     ligado a um lugar do mapa.
   - A tela de reivindicar o lugar ainda não existe no painel web. A RPC
     `loja_assumir_lugar` já existe, mas nenhuma tela a chama. Fazer essa tela
     antes, com busca do lugar por nome perto do endereço da loja.
3. **Compra no painel do lojista** (web)
   - Página "Destaque no mapa" com os planos, uma prévia do pin com a coroa e o
     período.
   - Cobrança por Pix e cartão no Asaas, por uma função nova
     `create-highlight-charge` com a chave de serviço. Nenhuma tela fala direto
     com o Asaas.
   - Cobrança pendente numa tabela `destaques_pedidos` (loja, plano, valor,
     status, `pagamento_ref`).
4. **Confirmação**
   - O webhook do Asaas confirma o pagamento e grava
     `lugares_destaques_pagos`, com `inicio_em = now()` e
     `fim_em = now() + dias`. Renovar com o destaque ainda ativo soma ao fim
     atual.
   - O webhook precisa ser idempotente: `pagamento_ref` já é `unique`.
   - Estorno ou chargeback: `status = 'reembolsado'` (a coroa some na hora),
     com aviso para a loja.
5. **Gestão do lojista**
   - Destaques ativos e vencidos, dias restantes, recibo, renovação e aviso 3
     dias antes de vencer (`notification_log`, tipo 'pagamento').
   - Métricas simples: quantas vezes o pin apareceu e quantas vezes a ficha foi
     aberta durante o destaque.
6. **Regras e conformidade**
   - Manter o selo "Destaque pago" visível no pin e na ficha. É publicidade
     identificada (CDC, art. 36).
   - O destaque não muda a ordem por distância nem esconde concorrentes.
   - Não vale para lugar do Google sem loja do PetLive ligada a ele.
   - Nota fiscal do serviço e termos de uso do destaque no cadastro da loja.
7. **Admin**
   - Lista de destaques e pedidos, cancelamento com motivo, reembolso e
     relatório de receita (`apps/web/src/app/admin`).

### Testes

- Banco em memória: compra, confirmação idempotente, renovação somando prazo,
  reembolso derrubando a coroa e loja não aprovada impedida.
- App: coroa e selo seguem `destaques_lugares` (já coberto) e somem quando o
  destaque é reembolsado.
- Webhook: assinatura inválida recusada e evento repetido sem efeito.
