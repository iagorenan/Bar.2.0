#requires -Version 5.1
<#
.SYNOPSIS
  Deploy seguro do MesaOS para o servidor Linux via SSH/SCP.

.DESCRIPTION
  - Não envia nem sobrescreve o .env de produção.
  - Não cria .env a partir de .env.example.
  - Mantém o volume oficial mesaos_mysql do docker-compose.yml.
  - Remove somente o override antigo gerado pelo deploy que usava
    mesaos_fresh_mysql.
  - Faz backup lógico do MySQL antes das migrações.
  - Não executa docker compose down.
  - Interrompe o deploy se build, migração ou health check falhar.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\deploy-mesaos.ps1
#>

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# Ajuste estes valores para o seu servidor.
$Target = 'lotustelecom@192.168.1.234'
$RemoteDir = '/home/lotustelecom/mesaos'
$SshKey = Join-Path $env:USERPROFILE '.ssh\mesaos_deploy'

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$ArchiveName = "mesaos-$Stamp.tar.gz"
$LocalArchive = Join-Path $env:TEMP $ArchiveName
$RemoteArchive = "/tmp/$ArchiveName"
$RemoteScript = "/tmp/mesaos-deploy-$Stamp.sh"
$LocalScript = Join-Path $env:TEMP "mesaos-deploy-$Stamp.sh"

function Invoke-Native {
    param(
        [Parameter(Mandatory)][string]$File,
        [Parameter(Mandatory)][string[]]$Arguments,
        [Parameter(Mandatory)][string]$FailureMessage
    )
    & $File @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$FailureMessage (código $LASTEXITCODE)."
    }
}

try {
    Write-Host '=== Deploy MesaOS ===' -ForegroundColor Cyan
    Write-Host "Servidor: $Target"
    Write-Host "Destino : $RemoteDir"

    if (-not (Test-Path -LiteralPath $SshKey -PathType Leaf)) {
        throw "Chave SSH não encontrada: $SshKey"
    }
    if (-not (Test-Path -LiteralPath "$SshKey.pub" -PathType Leaf)) {
        throw "Chave pública não encontrada: $SshKey.pub"
    }
    foreach ($bin in @('ssh.exe', 'scp.exe', 'tar.exe')) {
        if (-not (Get-Command $bin -ErrorAction SilentlyContinue)) {
            throw "Comando obrigatório não encontrado: $bin"
        }
    }

    Push-Location $Root
    try {
        if (-not (Test-Path -LiteralPath 'docker-compose.yml')) {
            throw 'docker-compose.yml não encontrado na raiz do projeto.'
        }
        if (-not (Test-Path -LiteralPath 'Dockerfile')) {
            throw 'Dockerfile não encontrado na raiz do projeto.'
        }

        # O .env nunca entra no pacote.
        Write-Host 'Criando pacote...' -ForegroundColor Cyan
        $tarArgs = @(
            '-czf', $LocalArchive,
            '--exclude=.env',
            '--exclude=.git',
            '--exclude=node_modules',
            '--exclude=.output',
            '--exclude=.tanstack',
            '--exclude=dist',
            '--exclude=*.zip',
            '--exclude=*.tar.gz',
            '--exclude=deploy-mesaos.ps1',
            '-C', $Root, '.'
        )
        Invoke-Native -File 'tar.exe' -Arguments $tarArgs -FailureMessage 'Falha ao criar pacote'

        $sshBase = @('-i', $SshKey, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15')
        Write-Host 'Verificando conexão SSH...' -ForegroundColor Cyan
        Invoke-Native -File 'ssh.exe' -Arguments ($sshBase + @($Target, 'echo SSH_OK')) -FailureMessage 'Falha na conexão SSH'

        Write-Host 'Enviando pacote...' -ForegroundColor Cyan
        Invoke-Native -File 'scp.exe' -Arguments (@('-i', $SshKey, '-o', 'BatchMode=yes', $LocalArchive, "${Target}:$RemoteArchive")) -FailureMessage 'Falha no envio do pacote'

        $remote = @'
#!/usr/bin/env bash
set -Eeuo pipefail

ARCHIVE="__REMOTE_ARCHIVE__"
TARGET="__REMOTE_DIR__"
STAMP="__STAMP__"
STAGE="/tmp/mesaos-stage-${STAMP}"
BACKUP_DIR="$HOME/mesaos-backups"
COMPOSE=(docker compose -p mesaos -f "$TARGET/docker-compose.yml")

cleanup() {
  rm -rf "$STAGE"
  rm -f "$ARCHIVE"
}
trap cleanup EXIT

if [[ ! -s "$ARCHIVE" ]]; then
  echo "ERRO: pacote ausente ou vazio: $ARCHIVE" >&2
  exit 10
fi

command -v docker >/dev/null || { echo "ERRO: Docker não instalado" >&2; exit 11; }
docker compose version >/dev/null
mkdir -p "$TARGET" "$STAGE"
tar -xzf "$ARCHIVE" -C "$STAGE"

# Não tocar no .env de produção: o arquivo não é enviado pelo pacote.
if [[ ! -s "$TARGET/.env" ]]; then
  echo "ERRO: $TARGET/.env não existe ou está vazio." >&2
  echo "Crie e valide o .env no servidor antes do deploy. Não será copiado .env.example." >&2
  exit 12
fi

# Copia os arquivos novos sem substituir .env e sem apagar dados persistentes.
# O pacote não contém node_modules, .git, .output nem dados do banco.
cp -a "$STAGE/." "$TARGET/"

# Remove apenas o override antigo conhecido que trocava o volume do MySQL.
LEGACY_OVERRIDE="$TARGET/docker-compose.override.yml"
if [[ -f "$LEGACY_OVERRIDE" ]] && grep -q 'mesaos_fresh_mysql' "$LEGACY_OVERRIDE"; then
  echo "Removendo override legado que apontava para volume incorreto..."
  rm -f "$LEGACY_OVERRIDE"
fi

cd "$TARGET"

# Falha cedo se .env ou Compose estiverem inválidos.
docker compose -p mesaos -f docker-compose.yml config -q

# Constrói a nova imagem antes de alterar o serviço em execução.
echo "Construindo imagem da aplicação..."
docker compose -p mesaos -f docker-compose.yml build app

# Garante que o banco definido no compose esteja ativo e saudável.
echo "Iniciando/verificando MySQL..."
docker compose -p mesaos -f docker-compose.yml up -d mysql

db_ready=0
for attempt in $(seq 1 60); do
  if docker compose -p mesaos -f docker-compose.yml exec -T mysql \
      sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqladmin ping -h 127.0.0.1 -uroot --silent' >/dev/null 2>&1; then
    db_ready=1
    break
  fi
  sleep 3
done
if [[ "$db_ready" -ne 1 ]]; then
  docker compose -p mesaos -f docker-compose.yml logs --tail=100 mysql || true
  echo "ERRO: MySQL não ficou saudável. Aplicação não será atualizada." >&2
  exit 20
fi

# Backup lógico antes de qualquer migração.
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
DB_BACKUP="$BACKUP_DIR/mesaos-db-before-${STAMP}.sql"
echo "Criando backup do banco em $DB_BACKUP ..."
if ! docker compose -p mesaos -f docker-compose.yml exec -T mysql \
    sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --single-transaction --routines --triggers --hex-blob "$MYSQL_DATABASE"' \
    > "$DB_BACKUP"; then
  rm -f "$DB_BACKUP"
  echo "ERRO: backup do banco falhou. Migrações não serão executadas." >&2
  exit 21
fi
if [[ ! -s "$DB_BACKUP" ]]; then
  rm -f "$DB_BACKUP"
  echo "ERRO: backup gerado está vazio. Migrações não serão executadas." >&2
  exit 22
fi
gzip -f "$DB_BACKUP"
chmod 600 "${DB_BACKUP}.gz"
echo "Backup concluído: ${DB_BACKUP}.gz"

# Migração é obrigatória: qualquer erro interrompe o deploy.
echo "Executando migrações..."
docker compose -p mesaos -f docker-compose.yml run --rm --no-deps app node scripts/migrate.js

# Recria somente a aplicação. Não derruba o banco nem os demais serviços.
echo "Atualizando aplicação..."
docker compose -p mesaos -f docker-compose.yml up -d --no-deps app

# Descobre a porta publicada pelo próprio Compose, respeitando APP_PORT.
PUBLISHED="$(docker compose -p mesaos -f docker-compose.yml port app 3000 | head -n1)"
PORT="${PUBLISHED##*:}"
if [[ -z "$PORT" || "$PORT" == "$PUBLISHED" ]]; then
  echo "ERRO: não foi possível identificar a porta publicada da aplicação." >&2
  exit 30
fi

echo "Aguardando aplicação em http://127.0.0.1:${PORT} ..."
app_ready=0
for attempt in $(seq 1 50); do
  if curl --fail --silent --show-error "http://127.0.0.1:${PORT}/" -o /dev/null 2>/dev/null; then
    app_ready=1
    break
  fi
  sleep 3
done

if [[ "$app_ready" -ne 1 ]]; then
  docker compose -p mesaos -f docker-compose.yml logs --tail=150 app || true
  echo "ERRO: aplicação não respondeu ao health check." >&2
  echo "O backup do banco foi preservado em ${DB_BACKUP}.gz" >&2
  exit 31
fi

echo
echo "Deploy concluído."
echo "Aplicação: http://127.0.0.1:${PORT}"
echo "Backup DB: ${DB_BACKUP}.gz"
echo "Volume MySQL utilizado: mesaos_mesaos_mysql (projeto Compose mesaos)"
'@

        $remote = $remote.Replace('__REMOTE_ARCHIVE__', $RemoteArchive)
        $remote = $remote.Replace('__REMOTE_DIR__', $RemoteDir)
        $remote = $remote.Replace('__STAMP__', $Stamp)
        $remote = $remote -replace "`r`n", "`n"
        [System.IO.File]::WriteAllText(
            $LocalScript,
            $remote,
            [System.Text.UTF8Encoding]::new($false)
        )

        Write-Host 'Enviando script remoto...' -ForegroundColor Cyan
        Invoke-Native -File 'scp.exe' -Arguments (@('-i', $SshKey, '-o', 'BatchMode=yes', $LocalScript, "${Target}:$RemoteScript")) -FailureMessage 'Falha ao enviar script remoto'

        Write-Host 'Executando deploy remoto...' -ForegroundColor Cyan
        Invoke-Native -File 'ssh.exe' -Arguments ($sshBase + @($Target, "bash '$RemoteScript'")) -FailureMessage 'Deploy remoto falhou'
        Write-Host 'Deploy finalizado com sucesso.' -ForegroundColor Green
    }
    finally {
        Pop-Location
    }
}
catch {
    Write-Host "ERRO: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
finally {
    Remove-Item -LiteralPath $LocalArchive -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $LocalScript -Force -ErrorAction SilentlyContinue
}
