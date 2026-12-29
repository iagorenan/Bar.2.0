# Mapa de rotas

**Atualizado em:** 2026-12-15
As rotas são geradas por TanStack Router a partir dos arquivos em `src/routes/`. Este mapa lista os arquivos encontrados; não substitui a validação de acesso/permissões em cada server function.

## Entrada e autenticação

| Arquivo | Rota/uso |
|---|---|
| `src/routes/index.jsx` | Página inicial |
| `src/routes/login.jsx` | Login |
| `src/routes/register.jsx` | Cadastro |
| `src/routes/forgot-password.jsx` | Recuperação de senha |
| `src/routes/reset-password.jsx` | Redefinição de senha |
| `src/routes/change-password.jsx` | Troca de senha |
| `src/routes/mfa.jsx` | Autenticação multifator |
| `src/routes/_guest.jsx` | Layout público |
| `src/routes/_authed.jsx` | Proteção/layout autenticado |

## Aplicação do cliente (`/app`)

Layout em `src/routes/_authed/app.jsx`; páginas em `src/routes/_authed/`:

`/app`, `/app/dashboard`, `/app/pos`, `/app/smartpos`, `/app/tables`, `/app/waiter`, `/app/products`, `/app/categories`, `/app/inventory`, `/app/stock`, `/app/orders`, `/app/live-orders`, `/app/delivery`, `/app/qr-menu`, `/app/payments`, `/app/cash`, `/app/reports`, `/app/customers`, `/app/users`, `/app/fiscal`, `/app/settings`, `/app/settings/incidents`, `/app/settings/integrations`, `/app/settings/printers`, `/app/settings/subscription`.

## Portal da plataforma (`/platform`)

Layout em `src/routes/_authed/platform.jsx`; páginas:

`/platform`, `/platform/dashboard`, `/platform/organizations`, `/platform/subscriptions`, `/platform/plans`, `/platform/modules`, `/platform/addons`, `/platform/invoices`, `/platform/vendors`, `/platform/incidents`, `/platform/audit`.

## Cardápios e pedidos públicos

- `src/routes/r.$slug.jsx` — cardápio público por slug.
- `src/routes/menu.$token.jsx` — cardápio/mesa por token.
- `src/routes/pedido.$token.jsx` — acompanhamento público de pedido.
- `src/routes/painel.jsx` — painel operacional público.

## API

- `src/routes/api/auth.$action.js`
- `src/routes/api/connecttef.$action.js`
- `src/routes/api/dashboard.stats.js`
- `src/routes/api/entities.$entity.js`
- `src/routes/api/integrations.$provider.js` — inclui o webhook iFood em `/api/integrations/ifood`.
- `src/routes/api/stock.adjust.js`
- `src/routes/api/resend.$action.js`

## Observação de manutenção

O mapa antigo citava nomes como `app.qrmenu.jsx`, `app.kds.jsx`, `app.kitchen.jsx` e `app.portal.jsx`, que não correspondem aos arquivos atuais. O inventário acima foi reconstruído da listagem de `src/routes/` em 2026-12-15.
