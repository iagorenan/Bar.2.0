#!/usr/bin/env bash
# backup-mesaos.sh — Cria backup do banco de dados e arquivos importantes.
# Uso:
#   bash backup-mesaos.sh           # Backup completo
#   bash backup-mesaos.sh --db_only # Apenas banco

set -Eeuo pipefail

BACKUP_DIR="${MESAOS_BACKUP_DIR:-/home/lotustelecom/mesaos-backups}"
DATE=$(date +%Y%m%d-%H%M%S)
BACKUP_FILE="mesaos-${DATE}.tar.gz"
DB_HOST="${MYSQL_HOST:-127.0.0.1}"
DB_PORT="${MYSQL_PORT:-3306}"
DB_USER="${MYSQL_USER:-mesaos}"
DB_PASSWORD="${MYSQL_PASSWORD:-}"
DB_NAME="${MYSQL_DATABASE:-mesaos}"

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

create_backup() {
    local rc=0

    # Backup do contêiner MySQL (recomendado)
    if docker compose -p mesaos -f /home/lotustelecom/mesaos/docker-compose.yml -f /home/lotustelecom/mesaos/docker-compose.override.yml exec -T mysql mysqldump -u root -p${DB_PASSWORD} ${DB_NAME} > /tmp/mesaos-${DATE}.sql 2>&1; then
        log "Backup SQL criado em /tmp/mesaos-${DATE}.sql"
    else
        log "ERRO: Falha ao criar dump SQL" >&2
        return 1
    fi

    # Compactar
    if tar -czf "${BACKUP_FILE}" -C /tmp mesaos-${DATE}.sql 2>/dev/null; then
        log "Backup compactado: ${BACKUP_FILE} ($(du -h ${BACKUP_FILE} | cut -f1))"
    else
        log "ERRO: Falha ao compactar" >&2
        return 1
    fi

    # Mover para diretório de backup
    if [ -d "${BACKUP_DIR}" ]; then
        mv "${BACKUP_FILE}" "${BACKUP_DIR}/"
        log "Arquivo movido para ${BACKUP_DIR}/"
    else
        mv "${BACKUP_FILE}" ./
        log "Arquivo salvo em: $(pwd)/${BACKUP_FILE}"
    fi

    # Limpar dump temporário
    rm -f /tmp/mesaos-${DATE}.sql

    log "Backup concluído com sucesso"
}

# Verificar dependências
command -v docker >/dev/null 2>&1 || { echo "ERRO: Docker não encontrado"; exit 1; }
command -v mysqldump >/dev/null 2>&1 || { echo "ERRO: mysqldump não encontrado"; exit 1; }

case "${1:-}" in
    --db_only)
        create_backup
        ;;
    *)
        create_backup
        ;;
esac
