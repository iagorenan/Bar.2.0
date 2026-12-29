# Mapa de módulos

**Atualizado em:** 2026-12-15
Mapa baseado nos arquivos atuais do projeto. Uma rota não garante que todos os fluxos do módulo estejam completos.

## Interface do cliente

Páginas em `src/routes/_authed/`, usando `src/routes/_authed/app.jsx` e `src/components/layout/AppShell.jsx`.

| Área | Arquivos principais |
|---|---|
| Visão geral | `app.index.jsx`, `app.dashboard.jsx` |
| PDV e Smart POS | `app.pos.jsx`, `app.smartpos.jsx` |
| Mesas e atendimento | `app.tables.jsx`, `app.waiter.jsx` |
| Produtos, categorias e estoque | `app.products.jsx`, `app.categories.jsx`, `app.inventory.jsx`, `app.stock.jsx` |
| Pedidos e delivery | `app.orders.jsx`, `app.live-orders.jsx`, `app.delivery.jsx` |
| Cardápio QR | `app.qr-menu.jsx`, `src/routes/menu.$token.jsx`, `src/routes/r.$slug.jsx` |
| Pagamentos e caixa | `app.payments.jsx`, `app.cash.jsx` |
| Relatórios, clientes e equipe | `app.reports.jsx`, `app.customers.jsx`, `app.users.jsx` |
| Configurações | `app.settings.jsx`, `app.settings_*.jsx` |
| Fiscal | `app.fiscal.jsx` |

## Portal Central

Rotas `src/routes/_authed/platform.*.jsx`, agrupadas por `platform.jsx` e `PlatformShell.jsx`. Inclui organizações, planos, módulos, adicionais, assinaturas, faturas, vendedores, incidentes e auditoria.

## Servidor e dados

- `src/lib/server/` contém server functions e integrações.
- `src/lib/db.server.js`, `database/schema.sql` e `database/migrations/` implementam persistência e evolução do schema.
- `src/routes/api/` contém handlers HTTP, integrações e webhooks.
- `modules.js`, `entitlements.js` e `module-catalog.js` tratam acesso por plano/organização.

## Integrações

- iFood: `ifood.js`, `ifood-api.server.js`, `ifood-events.server.js` e `src/routes/api/integrations.$provider.js`; estado parcial. Veja [`../integracoes/IFOOD.md`](../integracoes/IFOOD.md).
- ConnectTEF: `connecttef.js`, `connecttef-platform.js`, `connecttef-operations.js` e `src/routes/api/connecttef.$action.js`.
- Resend: `resend.js` e `src/routes/api/resend.$action.js`.
- Efí SaaS: `saas-finance.js`, `efi-credentials.js` e `efi-pix-transfer.js`; cadastro de vendedor/comissão e repasse Pix estão no código. O certificado precisa ser montado no runtime e o fluxo ainda não foi homologado. Veja [`../security/SAAS_FINANCE_PHASE1.md`](../security/SAAS_FINANCE_PHASE1.md).
- Outros provedores podem usar adaptadores sandbox; confirme antes de classificá-los como integrações reais.

## Comandos e documentação operacional

Scripts do `package.json`: `npm run dev`, `npm run build`, `npm run lint`, `npm test`, `npm run test:e2e`, `npm run db:migrate` e `npm run db:seed`.

- [Deploy](../DEPLOY.md)
- [Pagamentos e cancelamentos](../PAGAMENTOS_E_CANCELAMENTOS.md)
