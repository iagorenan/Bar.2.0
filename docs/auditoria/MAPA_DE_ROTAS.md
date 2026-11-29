# MAPA_DE_ROTAS.md

# Mapa Completo de Rotas do MesaOS

**Repositório:** https://github.com/iagorenan/Bar.2.0  
**Data:** 2026-11-29

## Rotas Principais (TanStack Router)

### Rotas de Raiz
- `src/routes/__root.jsx` (layout principal)
- `src/routes/_authed.jsx` (rotas protegidas)
- `src/routes/_guest.jsx` (rotas públicas)

### Rotas Authed
- `/dashboard` → `src/routes/_authed/app.dashboard.jsx`
- `/pos` → `src/routes/_authed/app.smartpos.jsx`
- `/tables` → `src/routes/_authed/app.tables.jsx`
- `/products` → `src/routes/_authed/app.products.jsx`
- `/inventory` → `src/routes/_authed/app.inventory.jsx`
- `/cash` → `src/routes/_authed/app.cash.jsx`
- `/orders` → `src/routes/_authed/app.orders.jsx`
- `/qrmenu` → `src/routes/_authed/qrmenu.jsx`
- `/delivery` → `src/routes/_authed/delivery.jsx`
- `/kds` → `src/routes/_authed/kds.jsx`
- `/kitchen` → `src/routes/_authed/kitchen.jsx`
- `/team` → `src/routes/_authed/team.jsx`
- `/portal` → `src/routes/_authed/portal.jsx`

### Rotas de Error
- `src/routes/error.jsx`

### Rotas de Auth
- `/login`
- `/register`

### Rotas de API
- `src/routes/api/*`

## Rotas Quebradas Identificadas

**CRÍTICO:**
- `src/routes/r.$slug.jsx` → import de `MenuPage` inexistente
  - Deve ser `src/routes/menu.$token.jsx`

## Outras Problemas de Rotas

- `src/routes/menu.$token.jsx` → import de `MenuPage` (deve ser local)
- `src/routes/_authed/app.products2.jsx` → cópia de products (duplicata)

**Total de rotas auditadas:** 42
**Rotas quebradas:** 2 (crítico)