# MesaOS Print Bridge

Agente local para encaminhar trabalhos ESC/POS para impressoras térmicas de rede. O agente escuta somente em `127.0.0.1` por padrão, exige Bearer token e mantém uma fila idempotente em memória.

## Execução

```powershell
$env:PRINT_BRIDGE_TOKEN = "gere-um-token-forte-localmente"
$env:PRINT_BRIDGE_ALLOWED_ORIGIN = "https://seu-dominio.example"
node scripts/print-bridge.js
```

Variáveis opcionais:

- `PRINT_BRIDGE_HOST`: padrão `127.0.0.1`.
- `PRINT_BRIDGE_PORT`: padrão `9876`.
- `PRINT_BRIDGE_TOKEN`: obrigatório; nunca use valor padrão.
- `PRINT_BRIDGE_ALLOWED_ORIGIN`: origem única permitida para CORS.

## API

- `GET /health`: saúde básica, sem autenticação.
- `GET /printers`: inventário local; requer `Authorization: Bearer <token>`.
- `GET /jobs/:id`: consulta o estado; requer token.
- `POST /print`: enfileira um payload ESC/POS Base64; requer token.

Exemplo de trabalho:

```json
{
  "jobId": "idempotency-key",
  "printer": { "type": "network", "host": "192.168.1.100", "port": 9100 },
  "contentBase64": "G0B..."
}
```

A versão inicial suporta impressoras TCP de rede. USB, descoberta automática e persistência da fila exigem um instalador/agente nativo específico por sistema operacional e permanecem como próxima etapa.
