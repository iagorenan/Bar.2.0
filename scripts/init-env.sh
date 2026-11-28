#!/usr/bin/env bash
# init-env.sh — Gera .env a partir de .env.example (unica fonte de modelo).
#
# Uso (no servidor, como o dono):
#   bash scripts/init-env.sh [--force]
#
# Sem --force: nao sobrescreve .env existente (seguro para re-deploy).
# Com --force: regrava do modelo (so em instanciacao nova).
set -Eeuo pipefail

TARGET="${MESAOS_HOME:-/home/lotustelecom/mesaos}"
MODEL="${MESAOS_HOME:-/home/lotustelecom}/.env.example"
ENV_FILE="${MESAOS_HOME:-/home/lotustelecom}/mesaos/.env"

FORCE="${1:-}"

if [[ ! -f "$TARGET" ]]; then
  echo "ERRO: $TARGET nao existe. Rode o deploy-mesaos.bat antes." >&2
  exit 1
fi

if [[ -f "$ENV_FILE" && "$FORCE" != "--force" ]]; then
  echo ".env ja existe em $ENV_FILE. Nada a fazer (use --force para regravar do modelo)."
  exit 0
fi

if [[ ! -f "$MODEL" ]]; then
  echo "ERRO: modelo $MODEL nao encontrado." >&2
  exit 1
fi

echo "=== Inicializando .env a partir de $MODEL ==="
cp -p "$MODEL" "$ENV_FILE"
chmod 600 "$ENV_FILE"
echo ".env criado: $ENV_FILE"
echo
echo "=== Checklist rapido (valores antes do primeiro deploy) ==="
echo "  [ ] MYSQL_PASSWORD         (senha forte)"
echo "  [ ] MYSQL_ROOT_PASSWORD    (senha forte)"
echo "  [ ] MESAOS_ADMIN_*         (conta admin real)"
echo "  [ ] CONNECTTEF_API_KEY     (se usar Smart POS)"
echo "  [ ] RESEND_API_KEY         (se usar e-mail transacional)"
echo "  [ ] PUBLIC_APP_URL         (URL real de acesso)"
echo
echo "Depois de ajustar, reinicie o app:"
echo "  cd $(dirname "$ENV_FILE")"
echo "  docker compose -p mesaos -f docker-compose.yml -f docker-compose.override.yml up -d"
