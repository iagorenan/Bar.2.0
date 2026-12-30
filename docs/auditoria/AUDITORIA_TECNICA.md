# Auditoria técnica MesaOS

**Referência inicial:** `feature/rbac-centralized-authorization`, commit `86a26d6a448d1e71e2548c6f54ff29233bf41b80`
**Estado após primeira rodada:** commit local `92c64e4` e alterações locais posteriores
**Data:** 29/12/2026
**Escopo:** código, arquitetura, testes automatizados, configuração de ambiente e revisão estática dos fluxos. Sem acesso a banco de produção, serviços externos ou impressoras.

## Resumo

O MesaOS tem módulos operacionais reais e arquitetura existente; não há motivo para reescrita. Foram corrigidos defeitos de RBAC, sessão, senha de banco, renderização de impressão, escopo de credenciais iFood, limites do Print Bridge e configuração/cobrança Efí. Permanecem pendentes provas de isolamento contra MySQL real, homologação de provedores, ensaio de restore e configuração Compose com Docker disponível.

## Inventário

| Módulo | Estado observado | Problema / gravidade | Arquivos principais | Correção / validação |
|---|---|---|---|---|
| RBAC | Parcial | **Crítica (corrigida):** `CLIENT_OWNER` herdava toda a lista `PERMISSIONS`, inclusive `saas.*`. Algumas rotas iFood usavam lista fixa de perfis e ignoravam `DENY`. | `src/lib/server/permissions.js`, `authorization.js`, `ifood.js`, `routes/api/integrations.$provider.js` | Dono recebe apenas permissões tenant; iFood usa autorização central. Teste de matriz e `DENY` passou. Revisar rotas e server functions restantes em seguida. |
| Autenticação | Parcial | **Alta (corrigida):** sessão válida devolvia usuário inativo sem verificar `status`. | `src/lib/db.server.js`, `src/lib/auth-middleware.js` | Estado é validado ao resolver sessão. Testes cobrem active/inactive/blocked; invalidação de sessões em alteração de senha/perfil ainda precisa ser auditada. |
| Banco/segredos | Parcial | **Alta (corrigida):** fallback de senha `mesaos` no pool. | `src/lib/db.server.js`, `.env.example`, `docker-compose.yml` | Pool falha se `MYSQL_PASSWORD`/`MYSQL_URL` estiver ausente. Ainda não há integração com MySQL isolado para provar operação. |
| Impressão web | Corrigida | **Alta:** interpolação de nomes, adicionais e observações em `document.write` permitia quebrar o documento. | `src/lib/print-document.js`, `src/lib/kitchen-ticket.js`, `src/routes/menu.$token.jsx` | Conteúdo usa DOM e `textContent`; teste com tags, handlers, aspas, caracteres e observação longa passa. Layout não foi validado em impressora física. |
| Print Bridge | Parcial, fortalecido | **Alta (mitigada):** destino TCP arbitrário e filas sem limite/TTL. | `scripts/print-bridge.js`, `scripts/print-bridge-policy.js`, `src/lib/server/printers.js`, `docs/PRINT-BRIDGE.md` | Allowlist explícita de IP/porta, limite de pendências, TTL e limpeza do Base64. Teste de política passa. Não foi testado em rede/impressora real. |
| iFood | Parcial | Fallback global de credenciais e autorização por perfil eram inconsistentes com tenant/RBAC. | `src/lib/server/ifood*.js`, `src/lib/server/workspace.js`, `routes/api/integrations.$provider.js` | Chamadas e assinatura exigem credenciais cifradas da loja; funções de leitura/gestão usam RBAC. HMAC continua validado sobre corpo bruto. Sem homologação externa. |
| Efí / cobrança SaaS | Parcial | Configuração do Portal Central não era usada em cobrança; certificado tinha caminho implícito; webhook registrava evento antes de aplicar estado; cobrança por fatura usava identificador novo em retentativas. UI aceitava boleto usando endpoint Pix. | `efi-credentials.js`, `efi-pix-transfer.js`, `efi-webhook.js`, `saas-invoice.js`, `customer-billing.js`, `saas-finance.js` | Configuração Efí central consumida, certificado/chave recebedora explícitos, `txid` estável por fatura e lock MySQL serializa chamadas. Webhook aplica estado antes de registrar evento. Boleto fica sinalizado indisponível. Testes locais passam; sem Efí sandbox. |
| Fiscal | Sandbox | Serviço PHP responde `queued` e declara que transmissão oficial requer certificado, CSC e configuração tributária. Não há evidência de montagem/assinatura/transmissão oficial. | `src/lib/server/fiscal-gateway.js`, `services/fiscal/public/index.php`, tela fiscal | Deve permanecer identificado como sandbox até integração real. Idempotência deve ser validada contra corrida e persistência SQL real. |
| MySQL/migrations | Parcial | `ensureSchema()` executa DDL, migrations e seeds no caminho de inicialização; statements de uma migration não compõem uma única transação. | `src/lib/db.server.js`, `database/schema.sql`, `database/migrations/*`, `scripts/migrate.js` | Não alterado nesta rodada, pois separar migrations exige definir e validar o processo de deploy/rollback. Prioridade operacional alta, sem migration destrutiva executada. |
| Multi-tenant | Parcial, não comprovado | Cliente de serviço ignora filtros automáticos; funções dependem de escopo explícito. Testes existentes usam mocks. | `db.server.js`, `authorization.js`, `workspace.js`, `entitlements.js`, API de entidades | Revisar consumidores e testar dois tenants em MySQL descartável antes de declarar isolamento ponta a ponta. |
| Docker/deploy/backup | Parcial | Dockerfile agora usa usuário `node`; Compose gera dependências de ambiente. YAML, restore e rollback não foram exercitados aqui. | `Dockerfile`, `docker-compose.yml`, `deploy-mesaos.ps1`, `scripts/backup-mesaos.sh` | Build do app passou. Docker CLI não existe neste ambiente; `docker compose config` e teste de restore não foram possíveis. Nenhum deploy foi feito. |
| UI assinatura | Parcial | Boleto era oferecido apesar de o adaptador de cobrança atual ser Pix. | `src/routes/_authed/app.settings_.subscription.jsx` | Boleto identificado como indisponível; Pix permanece ativo. |
| Pedido, estoque e comanda | Parcial, fortalecido | Preço e adicionais são reconstituídos no servidor; `min_select`/`max_select` não eram conferidos. Criação de mesa não impedia rótulo duplicado. | `src/lib/order-core.js`, `src/lib/server/workspace.js`, `src/lib/server/channels.js` | Adicionais obrigatórios/limites agora são conferidos; mesa cria e renomeia serializando pelo lock do estabelecimento; pedido POS lê catálogo dentro da transação. Testes unitários passam; sem concorrência real em MySQL. |
| Lint/build/testes | Passou localmente | Baseline tinha uma falha Efí por teste sem certificado. Lint global incluía auxiliares/vendor fora do produto. | `package.json`, `test/*`, `eslint.config.js` | Teste usa certificado falso; lint mira `src test scripts`. Rodada atual: 14 arquivos passaram, 1 integração foi ignorada sem `MYSQL_TEST_URL`; 82 passaram e 2 foram ignorados. Lint e build passaram sem aviso de `node:crypto`. |

## Dependências de fluxo

- Rotas e server functions autenticam via `requireUser`; a camada de serviço usa acesso privilegiado ao banco e cada operação deve aplicar autorização e escopo tenant.
- iFood liga credencial cifrada, conta merchant, eventos assinados, importação e transições operacionais. Uma falha entre chamada externa e gravação local ainda exige reconciliação.
- Cobrança SaaS liga fatura da assinatura, Efí e `EfiTransaction`. O `txid` estável e lock reduzem duplicidade; a prova final requer MySQL e sandbox Efí.
- Impressão do navegador e agente local são limites separados: conteúdo entra como texto no navegador e o agente só pode acessar destinos cadastrados.
- Pedido POS, preço/adicionais, baixa e estorno de estoque, pagamento de pedido/comanda e fechamento são transacionais no código. Produtos/grupos do pedido usam `establishment_id` e os saldos/pedidos alvo recebem checagem explícita de organização e estabelecimento. Isso é revisão de código; ainda não é prova SQL entre dois tenants.

## Trabalho feito

- Separadas permissões de plataforma e tenant; verificação central aplicada à integração iFood.
- Sessões recusam usuários desativados e banco não tem senha default silenciosa.
- Documentos de impressão usam DOM/texto seguro.
- Print Bridge restringe e limita trabalhos e armazena menos conteúdo.
- Efí usa credenciais centrais; certificado e chave recebedora são explícitos; cobrança por fatura tem identificador estável e lock distribuído no MySQL.
- Removido caminho incorreto de boleto via API Pix.
- Testes de regressão adicionados para RBAC, sessões, impressão, política Print Bridge, credenciais iFood e ordem do webhook.
- Limites mínimos/máximos de adicionais validados no servidor; mesa recebe lock do estabelecimento para impedir corrida de rótulos duplicados; catálogo do pedido POS é lido dentro da transação.

## Próximas etapas

1. Executar `npm run test:mysql:integration` com `MYSQL_TEST_URL` apontando para um banco descartável cujo nome contenha `test`, `spec`, `ci` ou `audit`. O teste cobre filtro entre tenants, `get` de Product/Order e `update`/`delete` de Product. O ambiente atual não tem serviço/CLI MySQL e o `.env` aponta para banco local sem nome isolado; não usar essa conexão para teste com escrita.
2. Provar concorrência de pagamento e estoque em MySQL descartável; revisar chamadas restantes com `serviceRole:true` e exportações.
3. Separar migrations do start depois de preparar execução em deploy, backup, verificação e rollback sem apagar volumes.
4. Criar testes de idempotência/concor­rência para Efí, iFood e fiscal; testar credenciais sandbox e reentrega de webhooks.
5. Validar Compose com Docker, restaurar backup em banco isolado e ensaiar rollback.
6. Revisar ações de mudança de senha/perfil para revogar sessões e revisar a lista total de server functions/rotas.

## Limitações

Não houve acesso a produção, MySQL de integração, sandbox Efí/iFood, impressoras ou Docker CLI. Assim, não se declara homologação, isolamento SQL ponta a ponta, restore real nem prontidão comercial. Nenhum dado de produção foi alterado e nenhum deploy foi executado.
