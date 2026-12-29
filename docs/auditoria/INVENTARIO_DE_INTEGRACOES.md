# Inventário de integrações

**Atualizado em:** 2026-12-15
“Parcial” significa que há código, mas o fluxo completo não está comprovado.

## Integrações externas

| Integração | Implementação | Estado | Observações |
|---|---|---|---|
| iFood | `ifood.js`, `ifood-api.server.js`, `ifood-events.server.js`, `src/routes/api/integrations.$provider.js` | Parcial | Credenciais cifradas por estabelecimento, merchants, estado, eventos/webhook, importação idempotente de novos pedidos, aceite/preparo/pronto/despacho, reviews e Shipping para pedido iFood existente. Cancelamento e Shipping para pedido originado no MesaOS continuam pendentes. [Guia iFood](../integracoes/IFOOD.md). |
| ConnectTEF | `connecttef*.js`, `src/routes/api/connecttef.$action.js` | Parcial | Smart POS/operações em fluxos específicos; exige credenciais e homologação. |
| Resend | `resend.js`, `src/routes/api/resend.$action.js` | Parcial | Serviço presente; validar domínio e chave. |
| Efí Pix SaaS | `saas-finance.js`, `efi-pix-transfer.js`, `efi-credentials.js` | Implementado no código; não homologado | Reserva/aprovação de comissão, envio Pix mTLS e consulta manual. Requer credenciais, chave de cifragem, certificado no runtime e chave Pix do pagador. Sem webhook de confirmação ou Pix real validado. |
| Stripe | Dependências em `package.json` | Não confirmado | Dependência não comprova integração funcional. |
| MySQL | `db.server.js`, schema e migrations | Implementado | Persistência e migrações do sistema. |

## Regras

- Integrações de cliente devem validar `organization_id` e `establishment_id` no servidor.
- Nunca registrar credenciais, tokens ou chaves em documentação/logs.
- Diferenciar código implementado, configuração disponível e homologação efetiva.
