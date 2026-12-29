# Financeiro SaaS Efí — estado atual

**Revisado em:** 2026-12-15

Este documento descreve o código encontrado no repositório. A presença dos fluxos não comprova homologação ou execução de Pix real.

## Base e credenciais

- Entidades registradas: `SaaSVendor`, `CommissionRule`, `SaaSCommission`, `EfiTransaction`, `EfiWebhookEvent`, `SaaSPayout` e `EfiIntegrationConfig`.
- A migration `002_saas_finance_foundation.sql` adiciona estruturas de idempotência, índices e lock financeiro.
- O acesso às funções administrativas é restrito a usuários `admin` do Portal Central.
- Credenciais podem ser cifradas com AES-256-GCM usando `EFI_CREDENTIALS_ENCRYPTION_KEY`; a chave deve ter 32 bytes em Base64 e ficar fora do repositório.

## Repasse Pix implementado no código

Em `src/lib/server/saas-finance.js`, o Portal Central pode cadastrar vendedor e chave Pix, atribuir vendedor a organização, registrar comissões, reservar comissões para repasse, aprovar manualmente o envio e consultar o estado do Pix. O fluxo usa idempotência (`id_envio`), credenciais Efí, mTLS com certificado PKCS#12, chave do pagador e consulta posterior do Pix enviado. Resultado inconclusivo fica `under_review` para evitar reenvio automático.

Esse fluxo é repasse de comissão a vendedor. Ele não implementa split automático das vendas/compras dos clientes.

## Requisitos e pendências

- Configurar no servidor `EFI_CREDENTIALS_ENCRYPTION_KEY`, credenciais Efí, `EFI_PIX_CERT_PASSWORD`, `EFI_PIX_PAYER_KEY` e o caminho `EFI_PIX_CERT_PATH`.
- O certificado precisa estar disponível dentro do container runtime por secret ou volume somente leitura. O Dockerfile atual não o copia nem monta; sem isso, a verificação de certificado no app ficará falsa.
- Não existe confirmação por webhook Efí nesse fluxo; o estado é consultado manualmente.
- Não há registro de homologação ponta a ponta nem de transferência real neste projeto/publicação.
- É necessária reconciliação após falha de comunicação, aprovação concorrente e resposta ambígua. O estado `under_review` exige análise manual.

## Segurança do certificado

Não versionar certificado, chave Pix ou credenciais e não incluí-los em imagens ou pacotes de deploy. O certificado existente na árvore/histórico do repositório deve ser considerado potencialmente exposto: substituir/rotacionar junto à Efí e removê-lo do versionamento conforme a política do repositório. Ver também [`INVENTARIO_DE_PROBLEMAS.md`](../auditoria/INVENTARIO_DE_PROBLEMAS.md).
