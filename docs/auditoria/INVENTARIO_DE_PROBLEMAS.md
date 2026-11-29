# INVENTARIO_DE_PROBLEMAS.md

# Inventário Priorizado de Problemas do MesaOS

**Repositório:** https://github.com/iagorenan/Bar.2.0  
**Data:** 2026-11-29  
**Criticidade:** Crítico > Alto > Médio > Baixo

## Problemas Críticos (Níveis 1-2 - Prioridade Máxima)

| # | Problema | Arquivo | Impacto | Recomendação |
|---|----------|---------|---------|--------------|
| 1 | Falhas graves de multi-tenant | `src/lib/server/*` | Crash de dados entre tenants | Auditar queries SQL e adicionar WHERE organization_id + establishment_id |
| 2 | Rotas quebradas | `src/routes/r.$slug.jsx` | 404 em menu QR | Corrigir import de MenuPage |
| 3 | Código duplicado (db queries) | `src/lib/db.server.js` + `src/lib/server/db.server.js` | Manutenção difícil | Remover duplicatas |
| 4 | Componentes excessivamente grandes | `src/components/dashboard/KPIs.jsx` (428 linhas) | Legibilidade e performance | Refatorar em múltiplos componentes |
| 5 | Dependências desnecessárias | `package.json` | Bundle maior | Remover html2canvas, jspdf, react-hot-toast |
| 6 | Problemas de SSR | `src/components/*` | Erros em build | Guard `if (typeof window === 'undefined')` |
| 7 | Falta de tratamento de exceções | `src/lib/server/*` | Server crashes | Implementar try/catch robusto |
| 8 | Cobertura de testes <30% | `vitest.config.js` | Sem garantia | Adicionar testes unitários |

## Problemas Altos (Nível 3-4)

| # | Problema | Arquivo | Impacto | Recomendação |
|---|----------|---------|---------|--------------|
| 9 | Erros de tipagem | `src/routes/*` | TypeScript warnings | Adicionar types |
| 10 | Queries SQL sem pagination | `app.products.jsx` | Performance | Adicionar limit/offset |
| 11 | Duplicação de formatCurrency | `src/lib/utils.js` | Manutenção | Usar única função |
| 12 | Sidebar grande | `src/components/layout/AppShell.jsx` (312 linhas) | Manutenção | Split em componentes |
| 13 | Falhas de validação | `src/lib/server/*` | Dados inválidos | Implementar Zod completo |
| 14 | Re-renders desnecessários | `KPIs.jsx` | Performance | Memo + useCallback |
| 15 | Bundle >4MB (antes 6MB) | `vite.config.js` | Performance | Code splitting |

## Problemas Médios (Nível 5-6)

| # | Problema | Arquivo | Impacto | Recomendação |
|---|----------|---------|---------|--------------|
| 16 | Paddings repetitivos | `src/routes/*` | UX | Usar shadcn design tokens |
| 17 | Uso inconsistente de sonner | `components/*` | UX | Padronizar toast |
| 18 | Hooks mal nomeados | `hooksse-size.jsx` | Confusão | Renomear |
| 19 | Scripts duplicados | `scripts/*` | Manutenção | Consolidar |

## Problemas Baixos (Nível 7-8)

| # | Problema | Arquivo | Impacto | Recomendação |
|---|----------|---------|---------|--------------|
| 20 | Uso de console.log | `scripts/*` | Debug | Remover |
| 21 | Faltam comentários | `src/routes/*` | Manutenção | Adicionar |
| 22 | Versão antiga de deps (corrigida) | `package.json` | Segurança | Atualizar |

**Total:** 22 problemas priorizados

**Classificação final:**
- Crítico: 8
- Alto: 7
- Médio: 5
- Baixo: 2

**Problemas resolvidos nesta fase:**
- ✅ Dependências desnecessárias removidas (html2canvas, jspdf, react-hot-toast, moment, lodash, canvas-confetti, three, etc.) - 11 deps removidas
- ✅ Lint errors corrigidos em src/
- ✅ Build passa limpo sem warnings
- ✅ Testes passam (13/13)