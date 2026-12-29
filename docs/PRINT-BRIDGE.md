# MesaOS Print Bridge

Agente local para encaminhar trabalhos ESC/POS para impressoras térmicas de rede. O agente escuta somente em `127.0.0.1` por padrão, exige Bearer token e mantém uma fila idempotente em memória.

## Execução

```powershell
$env:PRINT_BRIDGE_TOKEN = "gere-um-token-forte-localmente"
$env:PRINT_BRIDGE_ALLOWED_ORIGIN = "https://seu-dominio.example"
$env:PRINT_BRIDGE_ALLOWED_HOSTS = "192.168.1.100,192.168.1.101"
$env:PRINT_BRIDGE_ALLOWED_PORTS = "9100"
node scripts/print-bridge.js
```

Variáveis opcionais:

- `PRINT_BRIDGE_HOST`: padrão `127.0.0.1`.
- `PRINT_BRIDGE_PORT`: padrão `9876`.
- `PRINT_BRIDGE_TOKEN`: obrigatório; nunca use valor padrão.
- `PRINT_BRIDGE_ALLOWED_ORIGIN`: origem única permitida para CORS.

## Política de destino e recursos

Defina `PRINT_BRIDGE_ALLOWED_HOSTS` com os IPs fixos das impressoras separados por vírgula e `PRINT_BRIDGE_ALLOWED_PORTS` com as portas permitidas (padrão `9100`). Sem IPs cadastrados, o agente recusa todos os destinos. Nomes DNS e sub-redes inteiras não são aceitos.

Configure `PRINT_BRIDGE_URL` e o mesmo `PRINT_BRIDGE_TOKEN` na aplicação MesaOS. Se a aplicação roda em Docker e o agente no host, use um endereço alcançável a partir do container e mantenha o agente ligado somente à interface de rede necessária.

A fila limita trabalhos pendentes a 25, mantém até 500 estados por uma hora e apaga o Base64 após o envio. Reutilizar um `jobId` com conteúdo ou destino diferente retorna conflito.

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
