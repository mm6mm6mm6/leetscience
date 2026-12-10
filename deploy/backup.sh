#!/bin/sh
# Ночная резервная копия: дамп MongoDB и архив рисунков, хранятся последние 14 копий.
# Ставится в cron: /etc/cron.daily/leetscience-backup
set -eu
umask 077
APP=/opt/leetscience
DEST=/var/backups/leetscience
STAMP=$(date +%Y-%m-%d_%H%M)
mkdir -p "$DEST"
cd "$APP"
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T mongo mongodump --quiet --archive --gzip --db leetscience > "$DEST/db_$STAMP.archive.gz"
docker run --rm -v leetscience-course_uploads:/data:ro -v "$DEST":/out mirror.gcr.io/library/alpine:3 tar czf "/out/uploads_$STAMP.tar.gz" -C /data .
ls -1t "$DEST"/db_*.archive.gz | tail -n +15 | xargs -r rm -f
ls -1t "$DEST"/uploads_*.tar.gz | tail -n +15 | xargs -r rm -f
