# Auditoria e implementação RBAC centralizado

## Branch e base

- Branch: `feature/rbac-centralized-authorization`
- Commit-base: `b3a777f1575d91da775f2e346ed474f7b3918a3b`
- Alteração local preexistente preservada: `.env.example`
- Atualização remota não concluída por autenticação requerida pelo Git remoto.

## Estado encontrado

- Autenticação e sessões existentes em `src/lib/db.server.js` e `src/routes/api/auth.$action.js`.
- Entitlements de organização/plano em `src/lib/server/entitlements.js`.
- Regras anteriores baseadas em `staff_role` em `workspace.js` e `entities.$entity.js`.
- Navegação anterior baseada em cargos e features.
- Cadastro de equipe e funções personalizadas já existentes parcialmente.
- Não existia serviço central de autorização.

## Implementado nesta etapa

- Catálogo único de permissões em `src/lib/server/permissions.js`.
- Resolução central em `src/lib/server/authorization.js`.
- APIs `hasPermission`, `authorize`, `requirePermission`, `requireAnyPermission`, `requireAllPermissions` e `getEffectivePermissions`.
- Herança por função, exceções `ALLOW`/`DENY` e precedência de `DENY`.
- Validação de usuário ativo, organização, estabelecimento, função personalizada e plano.
- Server function para carregar permissões efetivas no frontend.
- Menu lateral passou a considerar permissões efetivas além das regras existentes.
- API genérica passou a exigir permissões específicas para operações de entidades graváveis.
- Contexto operacional passou a resolver permissões centrais para as regras de workspace.
- Testes unitários de RBAC e isolamento lógico.
- Alias `@/*` configurado no Vitest para validar os módulos centrais.

## Ainda pendente

- Substituir todas as condições legadas de `canManage`/`canOperate` por permissões granulares ação a ação.
- Auditoria persistente dos eventos RBAC e operações sensíveis.
- Limite concorrente de funcionários por plano.
- Testes de integração com MySQL real para todas as operações.
- Revisão específica de entregas atribuídas e escopo de relatórios.

## Validação executada

- ESLint em `src/`: aprovado.
- Testes: 7 arquivos, 35 testes aprovados.
- Build de produção: aprovado.

## Risco conhecido

A integração foi feita progressivamente para preservar regras de negócio existentes. Algumas server functions ainda possuem verificações de cargo legadas; elas continuam ativas e devem ser migradas individualmente antes de considerar a autorização granular completa.
