#!/usr/bin/env bash
# Backup harian database lewat container db. Simpan 14 hari terakhir.
# Pasang di cron (lihat docs/04-DEPLOY-UBUNTU.md).
set -euo pipefail

DIR=/var/backups/semut-nakal
APP_DIR=/opt/semut-nakal/app
mkdir -p "$DIR"
cd "$APP_DIR"

# Baca kredensial dari .env aplikasi.
# shellcheck disable=SC1091
set -a; source "$APP_DIR/.env"; set +a

docker compose exec -T db pg_dump -Fc -U "${POSTGRES_USER}" "${POSTGRES_DB}" \
  > "$DIR/semut_nakal-$(date +%F).dump"

find "$DIR" -name '*.dump' -mtime +14 -delete
