# Deploy do MesaOS

**Revisado em:** 2026-12-16  
**Script:** [`deploy-mesaos.ps1`](../deploy-mesaos.ps1)  
**Compose:** [`docker-compose.yml`](../docker-compose.yml)

## Publicação

No Windows, com OpenSSH, `tar.exe` e `scp.exe` disponíveis:

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy-mesaos.ps1
```

O script envia o projeto por SSH e sincroniza a versão completa para `/home/lotustelecom/mesaos` com `rsync --delete`. Mantém o `.env` e `docker-compose.override.yml` do servidor, e exclui certificados, chaves privadas, dependências e artefatos locais do pacote. O build Docker também ignora esses segredos. O `.env.example` contém apenas valores de exemplo.

O deploy nao exporta dump do MySQL. Os containers sao recriados sem `down -v`, e o Compose aponta para o volume de dados existente, preservando os arquivos do banco.

Antes de sincronizar os arquivos ou parar os containers, valida `MYSQL_PASSWORD` e `MYSQL_ROOT_PASSWORD`. Se o `.env` remoto estiver incompleto, tenta recuperar a configuração anterior; se necessário, envia somente essas duas variáveis do `.env` local por SCP e as mescla sem substituir as demais configurações remotas. A transferência usa uma pasta remota com permissão restrita e remove o arquivo temporário ao terminar. Se não houver valores válidos localmente, o deploy interrompe antes de sincronizar arquivos ou trocar containers e volumes. Depois valida o Compose e constrói a imagem, sem exportar dump do MySQL. O override exige Docker Compose v2.24.4 ou superior. O app é publicado em `127.0.0.1:3001` via proxy; MySQL não expõe porta pública. O script reutiliza, nesta ordem, `mesaos_mysql`, `bar20_mesaos_mysql` ou `mesaos_mesaos_mysql`, e testa uma resposta HTTP 2xx/3xx em `127.0.0.1:3001`.

As variáveis `EFI_*` são encaminhadas do `.env` do host para o container. O certificado PIX deve ser colocado fora da árvore do projeto em `/home/lotustelecom/.mesaos-secrets/efi-pix-client.p12`; o deploy monta esse arquivo como somente leitura em `/run/secrets/efi-pix-client.p12`. O script não cria credenciais EFI nem copia certificados para o servidor.

## Limites e recuperação

- O deploy guarda a imagem anterior e tenta restaurá-la se a nova versão falhar no health check. Confirme os logs e o serviço após qualquer rollback: `docker compose -p mesaos -f docker-compose.yml -f docker-compose.override.yml logs --tail=100 app mysql`.
- Para exportar um dump manualmente, use `scripts/backup-mesaos.sh`; o deploy não chama esse script. Ele grava em `/home/lotustelecom/mesaos-backups`, com permissões restritas e validação gzip. Configure `MESAOS_BACKUP_DIR` ou `MESAOS_COMPOSE_DIR` se os caminhos do servidor forem diferentes.
- Não use `docker compose down -v` em produção: isso remove volumes.
- O domínio público depende do proxy encaminhar HTTPS para a porta 3001.

## Registro de 2026-12-15

- A primeira inspeção não encontrou container, volume MySQL nem dump convencional anterior. Foi criado `mesaos_mysql` com um MySQL novo. Não foi possível confirmar nem restaurar dados legados fora dos locais inspecionados.
- A publicação completa mais recente sincronizou o projeto, construiu a imagem `sha256:4c2b9eef6155c0c10ecc5381ef637acac1ec7215e32d634e9de45f32a7884899`, manteve o volume `mesaos_mysql` e iniciou app, MySQL saudável e phpMyAdmin. O app respondeu no health check local; `https://mesasos.com.br` e o bundle JavaScript responderam HTTP 200.
- O arquivo `.connecttef_key` foi removido da raiz da aplicação e colocado em quarentena fora dela; o certificado EFI anterior foi movido para `/home/lotustelecom/.mesaos-secrets-quarantine/` com permissão restrita. Esses arquivos não entram no build.
- O deploy não executou testes automatizados. Build e verificações HTTP confirmam publicação e disponibilidade, mas não homologam operações de negócio ou integrações externas.

## Pendências EFI

No momento desta publicação, `EFI_CREDENTIALS_ENCRYPTION_KEY`, `EFI_PIX_CERT_PASSWORD`, `EFI_PIX_PAYER_KEY` e o novo certificado externo não estavam configurados no servidor. Assim, o site roda, mas os repasses PIX EFI continuam indisponíveis até que esses valores sejam configurados. O certificado antigo está em quarentena e não foi reutilizado.
