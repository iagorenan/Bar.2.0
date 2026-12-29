# PLANO_DE_EXECUCAO.md

# Plano de Execução — MesaOS Fase 04 — Etapa 1

> **Documento histórico (2026-11-29), não é o estado atual do projeto.** As tarefas e critérios abaixo descrevem um plano daquela etapa e não foram revalidados nesta atualização. Consulte [`MAPA_DE_MODULOS.md`](MAPA_DE_MODULOS.md), [`RELATORIO_GERAL.md`](RELATORIO_GERAL.md) e [`INVENTARIO_DE_PROBLEMAS.md`](INVENTARIO_DE_PROBLEMAS.md) para o retrato atual documentado.

**Repositório:** https://github.com/iagorenan/Bar.2.0  
**Data:** 2026-11-29  
**Status:** Etapa 1 iniciada (autorização para ajuste de estrutura)

## Etapa 1 — Preparar estrutura existente

**Objetivo:** Ajustar a estrutura para suportar funções personalizadas (CUSTOM).

### Tarefas:

1. **Adicionar `is_system` em roles**
   - Campo para distinguir função padrão vs personalizada
   - Funções padrão: `is_system = true`
   - Funções personalizadas: `is_system = false`

2. **Ajustar `staff_role` para aceitar `CUSTOM`**
   - Incluir `CUSTOM` nas opções válidas de `staff_role`
   - Validar que `CUSTOM` roles são por estabelecimento

3. **Atualizar navegação**
   - Garantir que `navigation.js` funcione com funções personalizadas
   - Usar flags `feature` existentes para controle de acesso

4. **Testar estrutura**
   - Build passa
   - Lint passa
   - Testes passam

### Deliverables da Etapa 1:

- `src/lib/server/team.js` — atualizado com suporte a `is_system` e `CUSTOM`
- `src/lib/server/entitlements.js` — ajustado para funções personalizadas
- `src/lib/navigation.js` — ajustado para funções personalizadas
- Documentação das mudanças

## Critérios de Aprovação da Etapa 1

1. ✅ `staff_role` aceita `CUSTOM` como valor válido
2. ✅ `is_system` campo adicionado ao modelo de roles
3. ✅ Funções padrão são marcadas `is_system = true`
4. ✅ Build passa sem erros
5. ✅ Lint passa sem erros
6. ✅ Testes passam (13/13)

## Próximos Passos

Após aprovação da Etapa 1: iniciar Etapa 2 — Implementar funções personalizadas.

---
**Status:** Etapa 1 em andamento.
**Próximo:** Aprovar e implementar as mudanças nos arquivos acima.
