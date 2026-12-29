# Integração iFood

**Atualizado em:** 2026-12-15  
**Estado:** parcial; os recursos descritos como implementados existem no código, mas a integração ainda não cobre o ciclo completo dos pedidos.

## Arquitetura atual

- A autenticação usa as credenciais criptografadas na integração do estabelecimento. As variáveis globais `IFOOD_CLIENT_ID`/`IFOOD_CLIENT_SECRET` permanecem somente como compatibilidade temporária com instalações antigas.
- Cada estabelecimento MesaOS vincula um merchant autorizado a um registro `DeliveryIntegration`.
- A vinculação rejeita um merchant que já esteja associado a outro estabelecimento/organização.
- As operações server-side exigem o módulo `integration:ifood` e, em `contextFor`, uma conta de gerente/administrador do cliente.
- O webhook atende `/api/integrations/ifood`; a rota verifica `x-ifood-signature` antes de persistir os eventos.
- O polling chama `/order/v1.0/orders:polling`, busca os detalhes de pedidos `PLACED`, cria pedidos pendentes de forma idempotente e confirma os eventos persistidos em `/order/v1.0/orders:acknowledgment`.

## Recursos presentes no código

| Recurso | Endpoints usados | Observações |
|---|---|---|
| Listar merchants autorizados | `GET /merchant/v1.0/merchants` | Paginação de até 20 páginas, 100 registros por chamada. |
| Vincular/desvincular loja | MesaOS `connectIfoodStore` / `disconnectIfoodStore` | A loja fica associada ao estabelecimento ativo. Desvincular pausa a integração. |
| Consultar estado da loja | `GET /merchant/v1.0/merchants/{merchantId}/status` | Exibido na tela Delivery. |
| Receber eventos | `POST /order/v1.0/orders:polling`, `POST /order/v1.0/orders:acknowledgment` e webhook assinado | Eventos são persistidos em `IntegrationEvent`; pedidos locais vinculados recebem atualizações operacionais e logísticas. |
| Importar pedidos | `GET /order/v1.0/orders/{id}` | Eventos de pedido novo criam pedidos `PENDING` no estabelecimento vinculado; IDs determinísticos impedem duplicação. Falha ao buscar os detalhes impede o acknowledgment para permitir nova tentativa. |
| Ciclo operacional do pedido | `POST /confirm`, `/startPreparation`, `/readyToPickup`, `/dispatch`, `GET /cancellationReasons`, `POST /requestCancellation` | As transições feitas no MesaOS enviam as ações correspondentes. Cancelamentos usam os motivos válidos retornados pelo iFood e só alteram o pedido após evento de confirmação. |
| Resumo e lista de avaliações | `GET /review/v2.0/merchants/{merchantId}/summary`, `GET /review/v2.0/merchants/{merchantId}/reviews` | A tela Delivery permite carregar páginas de avaliações. |
| Detalhe e resposta de avaliação | `GET .../reviews/{reviewId}`, `POST .../reviews/{reviewId}/answers` | Resposta validada no servidor com 10–300 caracteres e status `NOT_REPLIED`. |
| Cotação e solicitação de entregador para pedido da plataforma | `GET /shipping/v1.0/orders/{orderId}/deliveryAvailabilities`, `POST /shipping/v1.0/orders/{orderId}/requestDriver` | Exige pedido local elegível, vinculado ao `external_order_id`, com entrega do estabelecimento e estado `READY`. A cotação precisa corresponder ao pedido e não estar expirada. |
| Cancelar pedido de entregador | `POST /shipping/v1.0/orders/{orderId}/cancelRequestDriver` | Permitido enquanto o estado local for `REQUESTED`. A confirmação chega de forma assíncrona. |
| Consultar rastreamento | `GET /shipping/v1.0/orders/{orderId}/tracking` | Disponível após `ASSIGN_DRIVER`; o servidor limita as consultas a uma por 30 segundos por pedido. |

## Fluxo de configuração

1. Configure `IFOOD_CREDENTIALS_ENCRYPTION_KEY` (32 bytes em Base64) no ambiente. O gestor de cada estabelecimento informa o Client ID e Client Secret próprios na tela Delivery; esses segredos são criptografados no banco e nunca retornados à interface.
2. No Portal do Desenvolvedor iFood, solicite os acessos aos módulos exigidos pelo fluxo que será utilizado: Merchant, Order/Eventos e, para os novos recursos, Review e Shipping.
3. Cadastre o webhook no Portal iFood apontando para `https://<dominio-do-mesaos>/api/integrations/ifood`. A validação HMAC SHA-256 usa o Client Secret da integração correspondente ao merchant e compara com `x-ifood-signature` em hexadecimal.
4. Na tela **Delivery** de cada estabelecimento, busque os merchants autorizados e vincule a loja correspondente.
5. Teste o estado da loja e valide recebimento/persistência de eventos. Confira os logs do servidor sem registrar tokens ou credenciais.

O acesso efetivo a cada endpoint depende dos módulos liberados para o aplicativo e para o merchant no Portal iFood. Um `403` deve ser tratado como falta de acesso/configuração no provedor, não como confirmação de que a operação foi concluída.

## Limitações conhecidas

- O resultado do cancelamento é assíncrono. Se o iFood rejeitar a solicitação, o pedido permanece ativo; se aceitar, o registro local passa a `CANCELLED` e qualquer valor pré-pago fica como `REFUND_REQUIRED` para conciliação. A devolução ao consumidor não é executada automaticamente.
- O Shipping implementado é para pedido que já existe na plataforma iFood. O fluxo para pedido originado no MesaOS (`GET /shipping/v1.0/merchants/{merchantId}/deliveryAvailabilities` e `POST /shipping/v1.0/merchants/{merchantId}/orders`) não está implementado. Esse fluxo exige coordenadas/endereço, itens e dados de pagamento compatíveis com o contrato do iFood.
- Integrações antigas que ainda usam credenciais globais devem ser reconectadas com as credenciais do estabelecimento. A chave `IFOOD_CREDENTIALS_ENCRYPTION_KEY` precisa ser preservada e respaldada; sua perda impede descriptografar as credenciais já salvas.
- Catálogo, categorias, preços, disponibilidade/estoque, horários, interrupções, disputas e ações operacionais citadas em inventários antigos não devem ser consideradas entregues sem implementação e validação atuais.
- Os eventos são assíncronos. Uma resposta HTTP `202` ao solicitar entregador significa que a solicitação foi aceita para processamento, não que o entregador já foi atribuído.

## Arquivos relacionados

- API e server functions: [`src/lib/server/ifood.js`](../../src/lib/server/ifood.js)
- Cliente HTTP, token e assinatura: [`src/lib/server/ifood-api.server.js`](../../src/lib/server/ifood-api.server.js)
- Persistência/eventos: [`src/lib/server/ifood-events.server.js`](../../src/lib/server/ifood-events.server.js)
- Rota de webhook: [`src/routes/api/integrations.$provider.js`](../../src/routes/api/integrations.$provider.js)
- Configuração e avaliações: [`src/routes/_authed/app.delivery.jsx`](../../src/routes/_authed/app.delivery.jsx)
- Ações de entregador nos pedidos: [`src/components/orders/OrderCard.jsx`](../../src/components/orders/OrderCard.jsx), [`src/routes/_authed/app.orders.jsx`](../../src/routes/_authed/app.orders.jsx) e [`src/routes/_authed/app.live-orders.jsx`](../../src/routes/_authed/app.live-orders.jsx)

## Referências do provedor

- [Order details](https://developer.ifood.com.br/en-US/docs/food/guides/modules/order/details)
- [Review homologation](https://developer.ifood.com.br/en-US/docs/food/guides/modules/review/homologation)
- [Shipping endpoints](https://developer.ifood.com.br/en-US/docs/food/guides/modules/shipping/endpoints)
- [Orders on iFood platform](https://developer.ifood.com.br/en-US/docs/food/guides/modules/shipping/inside)
- [Orders outside iFood platform](https://developer.ifood.com.br/en-US/docs/food/guides/modules/shipping/outside)
