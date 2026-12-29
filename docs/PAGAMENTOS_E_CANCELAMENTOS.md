# Pagamentos e cancelamento de pedidos

**Revisado em:** 2026-12-15

## Pedidos e comandas

A tela [`app.payments.jsx`](../src/routes/_authed/app.payments.jsx) separa saldo de comandas e saldo de pedidos sem comanda. Pedidos com estado operacional `CANCELLED` não entram no saldo em aberto. Para comandas, o saldo é calculado a partir dos pedidos ativos retornados para o estabelecimento; o total e o valor pago dos pedidos cancelados são excluídos.

Ao cancelar um pedido pela operação autenticada em [`workspace.js`](../src/lib/server/workspace.js), o servidor:

- registra pagamentos locais como `REFUND_REQUIRED` quando o pedido cancelado já recebeu valores; esse estado exige devolução/conciliação manual e não afirma que o dinheiro já retornou;
- zera `paid_cents` do pedido e restaura o estoque dos itens;
- recalcula subtotal e total pago da comanda; se não restarem pedidos ativos e o saldo estiver quitado, fecha a comanda e libera a mesa;
- atualiza o estado operacional do pedido para `CANCELLED`.

A lista de recebimentos mostra `REFUND_REQUIRED` como **Devolução pendente** e `REFUNDED` apenas quando um estorno foi confirmado por uma operação específica. Pedidos do iFood têm regras próprias: cancelamento de pedido externo precisa sincronizar com o iFood e não deve ser feito pela transição local genérica.

## Limite financeiro importante

O cancelamento local não executa devolução de dinheiro na adquirente, Efí, ConnectTEF ou outro provedor. A conciliação e a operação de estorno no meio de pagamento precisam ser confirmadas separadamente antes de marcar um recebimento como `REFUNDED`.

## Validação

O build de produção foi concluído no deploy de 2026-12-15 e o app e o domínio responderam HTTP 200. Não foi executado um teste E2E de cancelamento, estorno, fechamento de comanda ou baixa/restauração de estoque durante essa publicação.
