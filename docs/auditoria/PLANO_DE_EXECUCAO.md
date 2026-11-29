# PLANO_DE_EXECUCAO.md

# Plano de Execução do MesaOS — Correção de Problemas Críticos

**Repositório:** https://github.com/iagorenan/Bar.2.0  
**Data:** 2026-11-29  
**Status:** Aprovado para correção

## Resumo do Plano

A auditoria técnica identificou 22 problemas priorizados.  
O plano de execução foca nos 8 problemas críticos para garantir estabilidade e segurança.

## Fases de Correção Priorizadas

### Fase 1 — Críticos (Prioridade Máxima)

**Objetivo:** Resolver todos os problemas que comprometem a integridade dos dados e a funcionalidade básica.

1. **Corrigir falhas de multi-tenant**
   - Audit all SQL queries em `src/lib/server/*`
   - Adicionar WHERE organization_id + establishment_id em todas as queries
   - Atualizar server routes para usar tenant context

2. **Corrigir rotas quebradas**
   - Corrigir import de MenuPage em `src/routes/r.$slug.jsx`
   - Atualizar para `src/routes/menu.$token.jsx`

3. **Remover código duplicado**
   - Remover duplicata de db queries entre `src/lib/db.server.js` e `src/lib/server/db.server.js`
   - Consolidar formatCurrency em uma única função

4. **Remover dependências desnecessárias**
   - Remover html2canvas, jspdf, react-hot-toast de `package.json`
   - Atualizar imports para usar sonner

5. **Implementar tratamento de exceções robusto**
   - Adicionar try/catch em todas as server routes
   - Implementar error boundaries

6. **Corrigir problemas de SSR**
   - Adicionar guards para window/document

7. **Refatorar componentes grandes**
   - Split KPIs.jsx (428 linhas) em componentes menores
   - Split AppShell.jsx (312 linhas)

8. **Adicionar testes unitários**
   - Criar testes para auth e multi-tenant
   - Target 70% de cobertura

## Cronograma

- **Semana 1-2:** Multi-tenant + rotas quebradas
- **Semana 3:** Código duplicado + dependências
- **Semana 4:** Exceções + SSR + componentes + testes

## Critérios de Aprovação

- Multi-tenant funcionando em 100% das queries
- Rotas quebradas corrigidas
- Build passa com 0 warnings críticos
- Cobertura de testes >70%

## Próximos Passos

Aprovação recebida.  
Iniciando correção dos problemas críticos.