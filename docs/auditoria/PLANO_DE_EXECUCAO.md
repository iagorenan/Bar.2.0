# PLANO_DE_EXECUCAO.md

# Plano de Execução — MesaOS Fase 04 (Testes e Refatoração)

**Repositório:** https://github.com/iagorenan/Bar.2.0  
**Data:** 2026-11-29  
**Status:** Em execução (autorização concedida)

## Estado Real do Código (auditado na prática)

| Métrica | Valor |
|---------|-------|
| Arquivos .jsx/.js em src/ | 182 |
| Maior arquivo (workspace.js) | 577 linhas |
| Segundo maior (sidebar.jsx) | 574 linhas |
| KPIs.jsx | 47 linhas (não 428) |
| Multi-tenant enforcements | 27 chamadas `requireTenantAccess` |
| Testes existentes | 4 arquivos, 13 testes passando |

## Fases da Fase 04

### Etapa 1 — Configurar cobertura de testes
- Instalar `@vitest/coverage-v8`
- Configurar `vitest.config.js` com reporter de cobertura
- Adicionar scripts de coverage no `package.json`

### Etapa 2 — Criar testes de isolamento multi-tenant (crítico)
- `test/tenant-isolation.test.js` — criado (2 testes passando)
- `test/db-queries.test.js` — testar filtro de `organization_id`/`establishment_id`
- `test/server-routes-mock.test.js` — testar server routes com tenant context

### Etapa 3 — Testes de negócios principais
- `test/format.test.js` — testar `brl()`, `toCents()`, datas `America/Sao_Paulo`
- `test/auth.test.js` — testar hash de senha, verificação, login

### Etapa 4 — Refatorar componentes grandes (>300 linhas)
- `src/lib/server/workspace.js` (577 linhas)
- `src/components/ui/sidebar.jsx` (574 linhas)
- `src/lib/db.server.js` (363 linhas)
- `src/lib/server/channels.js` (357 linhas)

### Etapa 5 — Validação final
- Cobertura >70% nos arquivos críticos
- Build limpo
- Lint limpo
- Todos os testes passam

## Critérios de Aprovação

- Cobertura de testes >70% em `src/lib/server/entitlements.js`, `src/lib/db.server.js`, `src/lib/format.js`
- Nenhum erro de lint em `src/`
- Build sem erros
- Multi-tenant isolado com testes verificando tentativas de acesso cruzado

## Próximos Passos

Executar Etapa 1-3, então validar cobertura.