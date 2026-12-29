# Estado técnico atual do MesaOS

**Atualizado em:** 2026-12-16
**Stack:** TanStack Start/Router, React 19, Tailwind, Node.js e MySQL. O relatório registra evidências do repositório e do deploy, não certifica homologação das integrações.

## Áreas mapeadas

O produto contém PDV, mesas, cardápio digital, pedidos, delivery, pagamentos/caixa, estoque, equipe, relatórios, fiscal e administração SaaS. Consulte o [mapa de rotas](MAPA_DE_ROTAS.md) e o [mapa de módulos](MAPA_DE_MODULOS.md).

## Integrações: estado observado

| Integração | Estado | Limite principal |
|---|---|---|
| iFood | Parcial | Merchants, eventos, reviews e Shipping para pedido iFood existente; pedidos novos não são importados ao PDV. [Detalhes](../integracoes/IFOOD.md). |
| ConnectTEF | Parcial | Há módulos e operações; depende de credenciais, equipamento e validação com provedor. |
| Efí Pix SaaS | Implementado no código; não homologado | Há fluxo de repasse Pix a vendedores/comissões. Certificado ausente do runtime e nenhum Pix real validado. [Detalhes](../security/SAAS_FINANCE_PHASE1.md). |
| Resend | Parcial | Serviço presente; depende de chave/domínio configurados. |
| MySQL | Presente | Schema, entidades e migrações no repositório. |

## Mudanças verificadas em 2026-12-15

- Deploy pelo script PowerShell corrigido para validar SSH, tolerar `.env` com CRLF, validar Compose, localizar volume MySQL e excluir worktrees e arquivos sensíveis do pacote.
- `docker-compose.yml` encaminha `MYSQL_URL` ao app; sem URL, o app usa o serviço `mysql` da rede Compose.
- Cancelar pedido local recalcula o saldo da comanda, atualiza valor pago, restaura estoque e libera mesa quando não restam pedidos/saldo. A tela Pagamentos exclui pedidos cancelados do saldo e rotula registros `REFUNDED` como **Estornado**.
- A segunda publicação foi construída no host; o volume `mesaos_mysql` foi reutilizado, MySQL ficou saudável e app/domínio responderam HTTP 200.
- A reconstrução desta revisão comparou SHA-256 de 14 arquivos centrais entre workspace e /home/lotustelecom/mesaos; todos coincidiram. A imagem ativa do container atende https://mesasos.com.br, cujo HTML referencia o bundle atualizado e respondeu HTTP 200.
- Na inspeção inicial não havia container/volume MesaOS, `MYSQL_URL` estava vazio e `127.0.0.1:3306` recusava conexão. O deploy criou um MySQL novo em `mesaos_mysql`; não foi localizado dump nos diretórios convencionais pesquisados. Não há confirmação de migração de dados legados.
- Não foram executados testes automatizados, E2E de cancelamento ou transações reais com iFood, Efí ou ConnectTEF nessa publicação.
- A revisão posterior encontrou certificado `.p12` e valores não-placeholder no `.env.example` remoto. O exemplo foi atualizado no host e o certificado foi movido para quarentena fora da aplicação, com modo `0600`; o app continuou respondendo HTTP 200. O certificado e credenciais que possam ser reais ainda precisam de rotação, e o arquivo não foi montado no container.

## Limites

- A presença de uma tela/biblioteca não prova que o fluxo de negócio esteja completo no backend.
- Integrações externas exigem credenciais, escopos no portal do provedor e validação autorizada.
- O build de produção foi executado no Docker do servidor. Lint e testes automatizados não foram executados nessa publicação.

## Implementações locais em 2026-12-16

- iFood agora aceita credenciais cifradas por estabelecimento, busca merchants com o app do cliente, importa pedidos PLACED de forma idempotente e envia as ações de aceite, início de preparo, pronto, despacho e solicitação de cancelamento com motivo. O resultado é atualizado pelos eventos assinados; pedidos recusados continuam ativos e cancelamentos aceitos ficam sujeitos à conciliação de valores.
- Convites para novos funcionários criam conta pendente, reservam a vaga do plano, enviam link temporário pelo Resend e só ativam a conta após definição de senha. Convites pendentes podem ser reenviados.
- Cancelamentos locais usam REFUND_REQUIRED quando houve pagamento; o rótulo REFUNDED fica reservado a devoluções realmente confirmadas.
- Operações dos adaptadores sandbox deixaram de retornar sucesso simulado. O portal de assinatura oferece acesso à configuração iFood e identifica os demais conectores como indisponíveis.
- O script de backup agora produz dump compactado validado com permissões restritas. O deploy cria backup antes da troca quando o MySQL está ativo e tenta restaurar a imagem anterior se o health check falhar.
- O arquivo de exemplo de produção foi substituído por variáveis de exemplo, sem credenciais embutidas.

Essas alterações são locais. Integrações, migrações de dados anteriores, chave de cifragem iFood, certificado/credenciais Efí, credenciais ConnectTEF, envio Resend e rollback ainda precisam de configuração/homologação no ambiente real. Não foi feito deploy nem teste transacional externo nesta revisão.

## Documentação relacionada

- [Mapa de rotas](MAPA_DE_ROTAS.md)
- [Mapa de módulos](MAPA_DE_MODULOS.md)
- [Inventário de integrações](INVENTARIO_DE_INTEGRACOES.md)
- [Guia iFood](../integracoes/IFOOD.md)
- [Auditoria RBAC](../security/RBAC_AUDIT.md)
- [Deploy](../DEPLOY.md)
- [Pagamentos e cancelamentos](../PAGAMENTOS_E_CANCELAMENTOS.md)
- [Financeiro SaaS Efí](../security/SAAS_FINANCE_PHASE1.md)
