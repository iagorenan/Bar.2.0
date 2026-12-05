# Fase 1 — Fundação do Financeiro SaaS Efí

## Implementado

- Entidades polimórficas registradas:
  - `SaaSVendor`
  - `CommissionRule`
  - `SaaSCommission`
  - `EfiTransaction`
  - `EfiWebhookEvent`
  - `SaaSPayout`
  - `EfiIntegrationConfig`
- Cliente de entidades atualizado.
- Migration `002_saas_finance_foundation.sql` criada com:
  - idempotência de eventos Efí;
  - índices de organização/status;
  - lock para processamento financeiro.
- Permissões administrativas exclusivas:
  - `saas.finance.view`
  - `saas.finance.manage`
  - `saas.vendors.manage`
  - `saas.commissions.manage`
  - `saas.payouts.manage`
  - `saas.efi.manage`
- Server functions restritas a `role === admin` para consultar e salvar a configuração SaaS da Efí.

## Não implementado nesta fase

- Cobrança real Efí.
- Split real.
- Criptografia gerenciada de credenciais.
- Webhook de produção.
- Cálculo e repasse de comissões.
- Cadastro visual de vendedores.

Esses itens permanecem bloqueados até configuração de KMS/secret manager, credenciais de homologação e confirmação da modalidade Split autorizada pela Efí. Nenhuma cobrança real foi ativada.
