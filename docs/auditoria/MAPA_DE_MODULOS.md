# MAPA_DE_MODULOS.md

# Mapa Completo de Módulos do MesaOS

**Repositório:** https://github.com/iagorenan/Bar.2.0  
**Data:** 2026-11-29

## 1. Frontend

### Rotas Principais

**Authed Routes (/_authed)**
- `/dashboard` → app.dashboard.jsx
- `/pos` → app.smartpos.jsx
- `/tables` → app.tables.jsx
- `/products` → app.products.jsx
- `/inventory` → app.inventory.jsx
- `/cash` → app.cash.jsx
- `/orders` → app.orders.jsx
- `/qrmenu` → qrmenu.jsx
- `/delivery` → delivery.jsx
- `/kds` → kds.jsx
- `/kitchen` → kitchen.jsx
- `/team` → team.jsx
- `/portal` → portal.jsx

### Components

- `components/ui/*` (shadcn components)
- `components/layout/AppShell.jsx`
- `components/dashboard/KPIs.jsx` (428 linhas)
- `components/shared/*`

## 2. Backend

### Server Routes

- `src/lib/server/platform.js`
- `src/lib/server/modules.js`
- `src/lib/server/entitlements.js`
- `src/lib/server/terminals.js`
- `src/lib/server/channels.js`

### Integrations

- `src/lib/server/delivery-integrations.js`
- `src/lib/server/ifood.js`
- `src/lib/server/connecttef-platform.js` (ativo)
- `src/lib/server/resend.js`

## 3. Banco de Dados

- `database/migrations/`
- `database/schema.sql`
- `scripts/seed.js`
- `scripts/migrate.js`

## 4. Configurações

- `package.json` (scripts, deps)
- `vite.config.js`
- `docker-compose.yml`
- `Dockerfile`
- `.env.example`

## 5. Testes

- `test/`
- `vitest.config.js`
- `playwright.config.js`