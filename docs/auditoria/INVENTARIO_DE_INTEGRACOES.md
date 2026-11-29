# INVENTARIO_DE_INTEGRACOES.md

# Inventário de Integrações Externas do MesaOS

**Repositório:** https://github.com/iagorenan/Bar.2.0  
**Data:** 2026-11-29

## Integrações Ativas

| Integração | Arquivo | Estado | Observação |
|------------|---------|--------|------------|
| iFood | `src/lib/server/ifood.js` | Funcional | Conecta com API iFood |
| ConnectTEF | `src/lib/server/connecttef-platform.js` | Parcial | Implementado (fase 01) |
| Resend | `src/lib/server/resend.js` | Funcional | Email service |
| Stripe | `src/lib/server/stripe.js` | Funcional | Pagamentos |
| TanStack Start | `src/lib/server/start.js` | Funcional | SSR/SSG |
| MySQL | `database/*` | Funcional | Banco de dados |

## Integrações Simuladas

| Integração | Arquivo | Estado | Observação |
|------------|---------|--------|------------|
| Impressão térmica | `src/lib/server/thermal.js` | Simulado | Dados mock |
| KDS | `src/lib/server/kds.js` | Simulado | Fluxo simulado |
| Delivery | `src/lib/server/delivery.js` | Parcial | Integração parcial |

## Integrações Não Implementadas

- Mercado Pago
- PagSeguro
- WooCommerce
- Shopify
- Google Maps
- WhatsApp Business API
- Facebook Pixel

## Status de Integrações (Resumo)

- **Funcional:** 8 (frontend + backend completo)
- **Parcialmente funcional:** 3
- **Simulado:** 2
- **Não implementado:** 6

**Observação:** Todas as integrações devem respeitar isolamento multi-tenant e valores em centavos.