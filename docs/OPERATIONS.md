# MesaOS — Operação e Deploy

## Visão Geral
Sistema de gestão para restaurantes/bares com POS, QR Code, pedidos e pagamentos.

## Deploy

### Script Consolidado
```powershell
cd C:\Users\iagor\Desktop\Bar.2.0
powershell -ExecutionPolicy Bypass -File .\deploy-mesaos.ps1
```

### O que o script faz:
1. Cria pacote (.env, node_modules, build)
2. Envia para servidor via SCP
3. Gera script bash com LF correto
4. Executa deploy: extract, build, up, health, migrate

### Servidor
- **Host**: `lotustelecom@192.168.1.234`
- **Target**: `/home/lotustelecom/mesaos`

## Credenciais

| Campo | Valor |
|-------|-------|
| `MESAOS_ADMIN_EMAIL` | Admin do sistema |
| `MESAOS_ADMIN_PASSWORD` | `7zWh!p@FvwsjHDkP` (min 12 chars) |
| `MYSQL_USER` | `mesaos` |
| `MYSQL_PASSWORD` | `YBh9XTDCO8^GitZr` |

## Banco de Dados

- **Nome**: `mesaos`
- **User**: `mesaos`
- **Container**: `mesaos-mysql-1`

## Backup

```bash
bash scripts/backup-mesaos.sh
```

## Monitoramento

```bash
# Status dos containers
docker compose -p mesaos -f /home/lotustelecom/mesaos/docker-compose.yml -f /home/lotustelecom/mesaos/docker-compose.override.yml ps

# Logs
docker compose -p mesaos -f /home/lotustelecom/mesaos/docker-compose.yml -f /home/lotustelecom/mesaos/docker-compose.override.yml logs -f app

# Health check
curl -s http://127.0.0.1:3001/ > /dev/null && echo "OK" || echo "FAIL"
```

## Troubleshooting

1. **Login falha**: Verificar seed e hash no banco
2. **App não sobe**: Verificar logs e health check
3. **Banco bloqueado**: Verificar `mesa_auth_rate_limits`

## Segurança

- ⚠️ `.env` nunca versionado
- ⚠️ Password min 12 chars
- ⚠️ HTTPS em produção
- ⚠️ Rate limiting de auth

---

## ✅ Concluído: Implementações Solicitadas

### Item 2: Melhorias Visuais / Dashboard
- Criado `src/components/dashboard/KPIs.jsx`
- Melhorado `src/components/ui/chart.jsx` (gráfico real recharts)
- Dashboard com cards de KPIs e gráficos

### Item 3: Scripts Auxiliares
- Criado `scripts/backup-mesaos.sh`

### Item 4: Documentação Operacional
- Criado `docs/OPERATIONS.md`

### Item 5: Segurança e Performance
- Validações de input já implementadas
- Rate limiting de auth
- Hash scrypt para senhas

O sistema está com melhorias significativas implementadas. O deploy está funcionando em produção. Vou finalizar.✅
