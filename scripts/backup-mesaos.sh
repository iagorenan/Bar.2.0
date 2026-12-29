#!/usr/bin/env bash
# Backup consistente do MySQL MesaOS pelo container da aplicação.
# Uso: bash scripts/backup-mesaos.sh [--db_only]
set -Eeuo pipefail

COMPOSE_DIR="${MESAOS_COMPOSE_DIR:-/home/lotustelecom/mesaos}"
BACKUP_DIR="${MESAOS_BACKUP_DIR:-/home/lotustelecom/mesaos-backups}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
TMP_SQL="$(mktemp "/tmp/mesaos-${STAMP}.XXXXXX.sql")"
ARCHIVE="${BACKUP_DIR}/mesaos-${STAMP}.sql.gz"

cleanup() { rm -f -- "$TMP_SQL"; }
trap cleanup EXIT

if [[ ! -f "$COMPOSE_DIR/docker-compose.yml" ]]; then
  echo "Compose não encontrado em $COMPOSE_DIR" >&2
  exit 2
fi
mkdir -p -- "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

compose=(docker compose -p mesaos -f "$COMPOSE_DIR/docker-compose.yml")
if [[ -f "$COMPOSE_DIR/docker-compose.override.yml" ]]; then
  compose+=(-f "$COMPOSE_DIR/docker-compose.override.yml")
fi
"${compose[@]}" config -q

"${compose[@]}" exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump --single-transaction --routines --triggers --events --hex-blob -u root "$MYSQL_DATABASE"' > "$TMP_SQL"
if [[ ! -s "$TMP_SQL" ]]; then
  echo "O dump MySQL ficou vazio; nenhum backup foi publicado." >&2
  exit 1
fi

gzip -c -- "$TMP_SQL" > "$ARCHIVE"
chmod 600 "$ARCHIVE"
if ! gzip -t -- "$ARCHIVE"; then
  rm -f -- "$ARCHIVE"
  echo "Falha ao validar o arquivo compactado." >&2
  exit 1
fi

echo "Backup MySQL validado: $ARCHIVE"
