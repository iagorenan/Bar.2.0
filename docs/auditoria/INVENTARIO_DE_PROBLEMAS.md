# Limitações e itens a validar

**Atualizado em:** 2026-12-16
Lacunas verificadas no código e pontos que exigem confirmação no ambiente real.

## Lacunas verificadas

| Prioridade | Área | Situação observada | Próximo passo |
|---|---|---|---|
| Alta | iFood — entrada de pedidos | Importação idempotente, aceite, preparo, pronto, despacho e solicitação de cancelamento implementados no código. Falta validar eventos e ações com merchant homologado. | Homologar o ciclo com iFood; a confirmação externa ainda depende do acesso e dos eventos do merchant. |
| Alta | iFood — Shipping fora da plataforma | Existe cotação/solicitação para pedido iFood existente; não existe criação de entrega iFood para pedido originado no MesaOS. | Implementar endereço/coordenadas, itens, pagamento, cotação e criação conforme contrato do provedor. |
| Alta | iFood — credenciais por cliente | A tela permite salvar credenciais criptografadas por estabelecimento e a autenticação/webhook escolhe as credenciais do merchant. A chave de cifragem precisa estar configurada no servidor; credenciais globais seguem como fallback legado. | Configurar `IFOOD_CREDENTIALS_ENCRYPTION_KEY`, migrar integrações antigas e validar isolamento com duas contas de cliente. |
| Média | iFood — escopos | Reviews e Shipping dependem de módulos liberados pelo iFood. | Homologar com merchant autorizado e confirmar acessos do app. |
| Média | Integrações genéricas | Adaptadores sandbox não equivalem a conexões reais. | Exibir o modo e homologar cada provedor separadamente. |
| Média | ConnectTEF e e-mail | Dependem de credenciais, equipamento, domínio e configuração externa. | Validar ponta a ponta em ambiente autorizado. |
| Alta | Certificado Efí | O Pix usa PKCS#12, mas o Dockerfile não monta certificado no runtime. A cópia `.p12` foi movida para quarentena fora da aplicação com modo `0600`, mas ainda não foi rotacionada nem montada no container. | Considerar exposto, rotacionar na Efí, remover do histórico/host e fornecer via secret/volume somente leitura; definir `EFI_PIX_CERT_PATH`. |
| Alta | Credenciais de exemplo | `.env.example` local e remoto agora usam placeholders; a configuração `.env` de produção foi mantida sem inspeção de valores. | Rotacionar credenciais possivelmente reais e atualizar/remover a cópia remota. |
| Alta | Dados MySQL legados | Inspeção de 2026-12-15 não encontrou container/volume MySQL MesaOS nem dump nos locais pesquisados; `MYSQL_URL` estava vazio e `127.0.0.1:3306` recusava conexão. O deploy inicializou `mesaos_mysql` novo. | Confirmar se há dados em outra origem; manter backups e documentar importação se aplicável. |
| Média | Estorno de pagamento | Cancelamento marca `REFUND_REQUIRED` e não chama o provedor. Existe solicitação de estorno ConnectTEF independente, confirmada por webhook; ela ainda não está vinculada ao cancelamento local. | Vincular cancelamento e estorno sem duplicar operações; tratar pagamentos mistos e conciliar resposta do provedor. |
| Média | Convite da equipe | Convites de novos usuários usam link de definição de senha e ativam a associação após o aceite; dependem do Resend/domínio configurados. | Homologar entrega, expiração, reenvio e cancelamento de convite. |
| Média | Rollback de deploy | O script tenta restaurar a imagem anterior se a nova versão falhar no health check. O mecanismo ainda precisa ser ensaiado no servidor; não houve deploy nesta revisão. | Ensaiar rollback em janela controlada e confirmar comportamento com imagem/instalação legada. |

## Verificações antes de uma liberação

- Executar lint, build, testes automatizados e fluxos E2E aplicáveis.
- Revisar autorização e isolamento organização/estabelecimento em leituras e escritas.
- Validar webhooks, repetição de eventos, falhas do provedor e recuperação.
- Conferir variáveis no ambiente sem exibir valores secretos.
- Rodar o fluxo completo com credenciais autorizadas e conferir logs, isolamento e conciliação financeira.
