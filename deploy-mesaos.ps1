#!/usr/bin/env pwsh
<#
.SYNOPSIS
Deploy consolidado do MesaOS para o servidor via SSH.
Cria o pacote, envia por SCP, extrai no servidor e sobe os containers
preservando o banco de dados e o .env existente.

.Uso
  powershell -ExecutionPolicy Bypass -File .\deploy-mesaos.ps1
#>

$ErrorActionPreference = "Stop"

# --- Configuracao ------------------------------------------------------------
$root         = Split-Path -Parent $MyInvocation.MyCommand.Path
$target = "lotustelecom@192.168.1.234"
$remoteTarget = "/home/lotustelecom/mesaos"
$stamp        = Get-Date -Format "yyyyMMdd-HHmmss"
$sshKey       = Join-Path $env:USERPROFILE ".ssh\mesaos_deploy"
$sshKeyPub    = Join-Path $env:USERPROFILE ".ssh\mesaos_deploy.pub"
$sshOpts      = @("-o", "BatchMode=yes", "-i", $sshKey)
$sshOpts2     = @("-o", "BatchMode=yes", "-o", "ConnectTimeout=10", "-i", $sshKey)

$localArchive   = Join-Path $env:TEMP "mesaos-deploy-$stamp.tar.gz"
$localScript    = Join-Path $env:TEMP "mesaos-deploy-$stamp.sh"
$remoteArchive  = "/tmp/mesaos-deploy-$stamp.tar.gz"
$remoteScript   = "/tmp/mesaos-deploy-$stamp.sh"

Write-Host "=== Deploy MesaOS ===" -ForegroundColor Cyan
Write-Host "Timestamp: $stamp"
Write-Host "Servidor : $target"
Write-Host ""

Push-Location $root
try {
    # --- 1. Garante a chave SSH autorizada ----------------------------------
    & ssh.exe @sshOpts $target "echo ping" 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Autorizando chave SSH no servidor..." -ForegroundColor Yellow
        $pub = (Get-Content -LiteralPath $sshKeyPub -Raw).Trim()
        $cmd = "mkdir -p ~/.ssh && chmod 700 ~/.ssh && (grep -qF '$pub' ~/.ssh/authorized_keys 2>/dev/null || echo '$pub' >> ~/.ssh/authorized_keys) && chmod 600 ~/.ssh/authorized_keys"
        & ssh.exe @sshOpts -o StrictHostKeyChecking=accept-new $target $cmd
        if ($LASTEXITCODE -ne 0) { throw "Nao foi possivel autorizar a chave SSH no servidor." }
    }

    # --- 2. Cria o pacote ---------------------------------------------------
    Write-Host "Criando pacote de deploy..." -ForegroundColor Cyan
    & tar.exe -czf $localArchive `
        --exclude=.env `
        --exclude=.mysql-* `
        --exclude=node_modules `
        --exclude=.output `
        --exclude=.tanstack `
        --exclude=.git `
        --exclude=*.zip `
        --exclude=*.tar.gz `
        --exclude=deploy-*.ps1 `
        --exclude=connecttef-smartpos-integrador.postman_collection.json `
        -C $root .
    if ($LASTEXITCODE -ne 0) { throw "Falha ao criar o pacote." }

    # --- 3. Envia o pacote --------------------------------------------------
    Write-Host "Enviando pacote ($([math]::Round((Get-Item $localArchive).Length/1KB))KB)..." -ForegroundColor Cyan
    & scp.exe @sshOpts $localArchive "${target}:${remoteArchive}"
    if ($LASTEXITCODE -ne 0) { throw "Falha ao enviar o pacote por SCP." }

    # --- 4. Monta o script remoto (LF obrigatorio) --------------------------
    # Here-string de aspas simples: nada e interpretado pelo PowerShell.
    # O unico valor dinamico (STAMP) e injetado logo abaixo.
    $bashTemplate = @'
#!/bin/bash
set -Eeuo pipefail

STAMP="__STAMP__"
ARCHIVE="/tmp/mesaos-deploy-${STAMP}.tar.gz"
HOME_DIR="/home/lotustelecom"
TARGET="$HOME_DIR/mesaos"
OLD="$HOME_DIR/Bar.2.0"
LEGACY="$HOME_DIR/mesaos"
BACKUP="$HOME_DIR/mesaos-backups/${STAMP}"
STAGE="$HOME_DIR/.mesaos-stage-${STAMP}"

if [[ ! -f "$ARCHIVE" ]]; then
    echo "Arquivo de deploy ausente: $ARCHIVE"
    exit 2
fi

echo "Extraindo pacote em $STAGE ..."
rm -rf "$STAGE"
mkdir -p "$STAGE"
tar -xzf "$ARCHIVE" -C "$STAGE"

# Cria o diretório alvo se não existir (primeiro deploy)
mkdir -p "$TARGET"

echo "Sincronizando arquivos para $TARGET (preservando .env e volumes)..."
cd "$STAGE"
while IFS= read -r -d '' f; do
    rel="${f#./}"
    # nunca sobrescreve o .env de producao
    if [[ "$rel" == ".env" ]]; then continue; fi
    mkdir -p "$TARGET/$(dirname "$rel")"
    cp -pf "$f" "$TARGET/$rel"
done < <(find . -type f -print0)
cd -

# --- Preserva o .env da instalacao anterior antes do fallback -----------------
# --- Reutiliza .env somente quando o destino não possui configuração ----------
if [[ ! -f "$TARGET/.env" ]]; then
  for DIR in "$OLD" "$LEGACY"; do
    if [[ -f "$DIR/.env" ]]; then
      echo ".env nao encontrado em $TARGET. Reutilizando configuracao de $DIR."
      cp -p "$DIR/.env" "$TARGET/.env"
      chmod 600 "$TARGET/.env"
      break
    fi
  done
fi

# --- Gera .env a partir de .env.example se ainda nao existir ----------------
if [[ ! -f "$TARGET/.env" ]]; then
    if [[ -f "$TARGET/.env.example" ]]; then
        echo ".env nao encontrado. Gerando a partir de .env.example."
        cp -p "$TARGET/.env.example" "$TARGET/.env"
        chmod 600 "$TARGET/.env"
    else
        echo "ERRO: nem .env nem .env.example disponiveis em $TARGET" >&2
        exit 2
    fi
fi

# --- Valida variaveis obrigatorias antes do Compose --------------------------
set -a
source "$TARGET/.env"
set +a
if [[ -z "${MYSQL_PASSWORD:-}" || -z "${MYSQL_ROOT_PASSWORD:-}" ]]; then
    echo "ERRO: MYSQL_PASSWORD e MYSQL_ROOT_PASSWORD precisam estar preenchidos em $TARGET/.env" >&2
    echo "O deploy foi interrompido antes de alterar containers ou volumes." >&2
    exit 2
fi

# --- Override do docker-compose (banco preservado em volume dedicado) -------
cat > "$TARGET/docker-compose.override.yml" <<EOF
services:
  mysql:
    ports: !override []
    volumes: !override
      - mesaos_fresh_mysql:/var/lib/mysql
  app:
    ports: !override
      - "3001:3000"

volumes:
  mesaos_fresh_mysql:
    name: mesaos_fresh_mysql
EOF

echo "Construindo imagem..."
(cd "$TARGET" && docker compose -p mesaos -f docker-compose.yml -f docker-compose.override.yml build app)

echo "Desativando instalacao anterior..."
if [[ -d "$OLD" && -f "$OLD/docker-compose.yml" ]]; then
    (cd "$OLD" && docker compose -p bar20 down --remove-orphans) || true
fi
(cd "$TARGET" && docker compose -p mesaos -f docker-compose.yml -f docker-compose.override.yml down --remove-orphans) || true

echo "Subindo containers..."
(cd "$TARGET" && docker compose -p mesaos -f docker-compose.yml -f docker-compose.override.yml up -d)

echo "Aguardando health check em http://127.0.0.1:3001 ..."
healthy=0
for attempt in $(seq 1 50); do
    if curl --fail --silent http://127.0.0.1:3001/ -o /dev/null 2>/dev/null; then
        healthy=1
        break
    fi
    sleep 3
done
if [[ "$healthy" -ne 1 ]]; then
    echo "AVISO: MesaOS nao respondeu HTTP 200 na porta 3001." >&2
    (cd "$TARGET" && docker compose -p mesaos logs --tail=50 app) || true
    exit 1
fi

echo "Rodando migracoes..."
(cd "$TARGET" && docker compose exec -T app node scripts/migrate.js)

# --- Arquiva instalacao legada ---------------------------------------------
if [[ -d "$OLD" ]]; then
    echo "Arquivando instalacao legada em $BACKUP ..."
    mkdir -p "$BACKUP"
    mv "$OLD" "$BACKUP/Bar.2.0-previous"
fi

rm -rf "$STAGE" "$ARCHIVE" "$0"

echo ""
echo "Deploy concluido: http://100.74.62.94:3001"
'@

    $bashScript = $bashTemplate.Replace("__STAMP__", $stamp)

    # Grava com LF puro (WriteAllText nao adiciona CRLF nem BOM)
    $bashScript = $bashScript -replace "`r`n", "`n"
    [System.IO.File]::WriteAllText($localScript, $bashScript, (New-Object System.Text.UTF8Encoding($false)))

    # --- 5. Envia e executa o script remoto ---------------------------------
    Write-Host "Enviando script de deploy..." -ForegroundColor Cyan
    & scp.exe @sshOpts $localScript "${target}:${remoteScript}"
    if ($LASTEXITCODE -ne 0) { throw "Falha ao enviar o script remoto." }

    Write-Host "Executando deploy remoto..." -ForegroundColor Cyan
    Write-Host ""
    & ssh.exe @sshOpts2 $target "bash '$remoteScript'"
    if ($LASTEXITCODE -ne 0) { throw "O deploy remoto falhou. Backups em ~/mesaos-backups/." }

    Write-Host ""
    Write-Host "=== Deploy concluido com sucesso ===" -ForegroundColor Green
}
finally {
    Pop-Location
    Remove-Item -LiteralPath $localArchive -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $localScript  -Force -ErrorAction SilentlyContinue
}