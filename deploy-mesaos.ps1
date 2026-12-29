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
$target = "lotustelecom@100.74.62.94"
$stamp        = Get-Date -Format "yyyyMMdd-HHmmss"
$sshKey       = Join-Path $env:USERPROFILE ".ssh\mesaos_deploy"
$sshOpts      = @("-o", "BatchMode=yes", "-o", "ConnectTimeout=10", "-o", "StrictHostKeyChecking=accept-new", "-i", $sshKey)
$sshOpts2     = $sshOpts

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
    # --- 1. Valida acesso SSH ------------------------------------------------
    if (-not (Test-Path -LiteralPath $sshKey -PathType Leaf)) {
        throw "Chave SSH privada nao encontrada em '$sshKey'. Configure a chave de deploy antes de continuar."
    }
    $sshCheck = & ssh.exe @sshOpts $target "echo ping" 2>&1
    if ($LASTEXITCODE -ne 0) {
        $sshDetails = ($sshCheck | Out-String).Trim()
        throw "Falha na conexao SSH com $target. Confira conectividade e autorizacao da chave em ~/.ssh/authorized_keys. Detalhe: $sshDetails"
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
        --exclude=.kilo `
        --exclude=.aws `
        --exclude=.codex `
        --exclude=.opencode `
        --exclude=.agents `
        --exclude=.connecttef_key `
        --exclude=.env.production.example `
        --exclude=.env.local `
        --exclude=.env.local.* `
        --exclude=*.p12 `
        --exclude=*.pem `
        --exclude=*.key `
        --exclude=*.crt `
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
ROLLBACK_IMAGE="mesaos-app:rollback-${STAMP}"
DEPLOY_SWITCHED=0

rollback_deploy() {
  local rc=$?
  trap - ERR
  if [[ "$DEPLOY_SWITCHED" == "1" ]] && [[ -n "$ROLLBACK_IMAGE" ]] && docker image inspect "$ROLLBACK_IMAGE" >/dev/null 2>&1; then
    echo "Falha após a troca dos containers; restaurando a imagem anterior..." >&2
    (cd "$TARGET" && docker compose -p mesaos -f docker-compose.yml -f docker-compose.override.yml down --remove-orphans) || true
    docker tag "$ROLLBACK_IMAGE" mesaos-app:latest
    (cd "$TARGET" && docker compose -p mesaos -f docker-compose.yml -f docker-compose.override.yml up -d --no-build) || true
    for attempt in $(seq 1 30); do
      status=$(curl --silent --max-time 5 --output /dev/null --write-out '%{http_code}' http://127.0.0.1:3001/ || true)
      if [[ "$status" =~ ^[23][0-9][0-9]$ ]]; then echo "Versão anterior restaurada." >&2; break; fi
      sleep 2
    done
  elif [[ "$DEPLOY_SWITCHED" == "1" && -f "$OLD/docker-compose.yml" ]]; then
    echo "Imagem anterior ausente; tentando reiniciar a instalação antiga..." >&2
    (cd "$OLD" && docker compose -p bar20 up -d) || true
  fi
  exit "$rc"
}
trap rollback_deploy ERR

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

echo "Sincronizando versão completa para $TARGET; preservando .env e override local..."
QUARANTINE="$HOME_DIR/.mesaos-secrets-quarantine"
if [[ -f "$TARGET/.connecttef_key" ]]; then
    install -d -m 700 "$QUARANTINE"
    mv "$TARGET/.connecttef_key" "$QUARANTINE/connecttef-key-${STAMP}"
    chmod 600 "$QUARANTINE/connecttef-key-${STAMP}"
fi
rsync -a --delete \
    --exclude='/.env' \
    --exclude='/docker-compose.override.yml' \
    --exclude='/.agents/' \
    --exclude='/.kilo/' \
    --exclude='/.opencode/' \
    --exclude='/.connecttef_key' \
    "$STAGE/" "$TARGET/"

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

# Mantem a URL publica alinhada ao dominio atual sem alterar os demais segredos.
if grep -q '^PUBLIC_APP_URL=' "$TARGET/.env"; then
    sed -i 's|^PUBLIC_APP_URL=.*|PUBLIC_APP_URL=https://mesasos.com.br|' "$TARGET/.env"
else
    printf '\nPUBLIC_APP_URL=https://mesasos.com.br\n' >> "$TARGET/.env"
fi
chmod 600 "$TARGET/.env"

# --- Valida variaveis obrigatorias sem executar o conteudo do .env -----------
env_has_value() {
    awk -F= -v key="$1" '
        $1 == key {
            value = substr($0, index($0, "=") + 1)
            sub(/\r$/, "", value)
            gsub(/^[[:space:]]+|[[:space:]]+$/, "", value)
            if (value != "") found = 1
        }
        END { exit(found ? 0 : 1) }
    ' "$TARGET/.env"
}
env_is_placeholder() {
    awk -F= -v key="$1" '
        $1 == key {
            value = substr($0, index($0, "=") + 1)
            sub(/\r$/, "", value)
            gsub(/^[[:space:]"]+|[[:space:]"]+$/, "", value)
            value = tolower(value)
            if (value ~ /^(replace_with_|change_me|your_)/) found = 1
        }
        END { exit(found ? 0 : 1) }
    ' "$TARGET/.env"
}
if ! env_has_value MYSQL_PASSWORD || ! env_has_value MYSQL_ROOT_PASSWORD || env_is_placeholder MYSQL_PASSWORD || env_is_placeholder MYSQL_ROOT_PASSWORD; then
    echo "ERRO: MYSQL_PASSWORD e MYSQL_ROOT_PASSWORD precisam estar preenchidos em $TARGET/.env" >&2
    echo "O deploy foi interrompido antes de alterar containers ou volumes." >&2
    exit 2
fi

# --- Override do docker-compose (reusa o volume de banco existente) ---------
MYSQL_VOLUME_NAME="mesaos_mysql"
if ! docker volume inspect "$MYSQL_VOLUME_NAME" >/dev/null 2>&1; then
    for CANDIDATE in bar20_mesaos_mysql mesaos_mesaos_mysql; do
        if docker volume inspect "$CANDIDATE" >/dev/null 2>&1; then
            MYSQL_VOLUME_NAME="$CANDIDATE"
            break
        fi
    done
fi
echo "Volume MySQL selecionado: $MYSQL_VOLUME_NAME"
cat > "$TARGET/docker-compose.override.yml" <<EOF
services:
  mysql:
    ports: !override []
    volumes: !override
      - mesaos_mysql:/var/lib/mysql
  app:
    ports: !override
      - "3001:3000"
    environment:
      EFI_PIX_CERT_PATH: /run/secrets/efi-pix-client.p12

volumes:
  mesaos_mysql:
    name: $MYSQL_VOLUME_NAME
EOF

EFI_CERT_SOURCE="$HOME_DIR/.mesaos-secrets/efi-pix-client.p12"
if [[ -f "$EFI_CERT_SOURCE" ]]; then
    cat >> "$TARGET/docker-compose.override.yml" <<EOF
    volumes:
      - type: bind
        source: $EFI_CERT_SOURCE
        target: /run/secrets/efi-pix-client.p12
        read_only: true
EOF
    echo "Certificado Pix disponível como volume somente leitura."
else
    echo "Certificado Pix não configurado em $EFI_CERT_SOURCE; repasses Efí ficarão indisponíveis."
fi

echo "Construindo imagem..."
(cd "$TARGET" && docker compose -p mesaos -f docker-compose.yml -f docker-compose.override.yml config -q) || {
    echo "ERRO: Compose nao conseguiu validar os arquivos. O override usa !override e requer Docker Compose v2.24.4 ou superior." >&2
    exit 2
}
BUILDER_NAME="mesaos-deploy-builder"
if ! docker buildx inspect "$BUILDER_NAME" >/dev/null 2>&1; then
    echo "Criando builder BuildKit isolado para o deploy..."
    docker buildx create --name "$BUILDER_NAME" --driver docker-container >/dev/null
fi
docker buildx inspect "$BUILDER_NAME" --bootstrap
if docker image inspect mesaos-app:latest >/dev/null 2>&1; then
    docker tag mesaos-app:latest "$ROLLBACK_IMAGE"
else
    ROLLBACK_IMAGE=""
fi
(cd "$TARGET" && docker compose -p mesaos -f docker-compose.yml -f docker-compose.override.yml build --builder "$BUILDER_NAME" app)

if (cd "$TARGET" && docker compose -p mesaos -f docker-compose.yml -f docker-compose.override.yml ps --status running -q mysql | grep -q .); then
    echo "Criando e validando backup do MySQL antes da troca..."
    (cd "$TARGET" && bash scripts/backup-mesaos.sh)
else
    echo "MySQL ainda não está em execução; primeiro deploy sem backup anterior."
fi

echo "Desativando instalacao anterior..."
if [[ -d "$OLD" && -f "$OLD/docker-compose.yml" ]]; then
    (cd "$OLD" && docker compose -p bar20 down --remove-orphans) || true
fi
(cd "$TARGET" && docker compose -p mesaos -f docker-compose.yml -f docker-compose.override.yml down --remove-orphans) || true
DEPLOY_SWITCHED=1

echo "Subindo containers..."
(cd "$TARGET" && docker compose -p mesaos -f docker-compose.yml -f docker-compose.override.yml up -d)

echo "Aguardando health check em http://127.0.0.1:3001 ..."
healthy=0
for attempt in $(seq 1 50); do
    status=$(curl --silent --max-time 5 --output /dev/null --write-out '%{http_code}' http://127.0.0.1:3001/ || true)
    if [[ "$status" =~ ^[23][0-9][0-9]$ ]]; then
        healthy=1
        break
    fi
    sleep 3
done
if [[ "$healthy" -ne 1 ]]; then
    echo "ERRO: MesaOS nao respondeu com status 2xx/3xx na porta 3001." >&2
    (cd "$TARGET" && docker compose -p mesaos logs --tail=100 app mysql) || true
    false
fi

trap - ERR

echo "Migrations versionadas aplicadas pelo ensureSchema do aplicativo."

# --- Arquiva instalacao legada ---------------------------------------------
if [[ -d "$OLD" ]]; then
    echo "Arquivando instalacao legada em $BACKUP ..."
    mkdir -p "$BACKUP"
    mv "$OLD" "$BACKUP/Bar.2.0-previous"
fi

rm -rf "$STAGE" "$ARCHIVE" "$0"

echo ""
echo "Deploy concluido: https://mesasos.com.br"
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
