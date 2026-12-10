#!/bin/sh
# Выкладка на сервер с рабочей машины: код из git (только закоммиченное) → /opt/leetscience → пересборка стека.
# Caddy пересоздаётся всегда: смонтированный Caddyfile после выкладки – новый файл, старый контейнер его не видит.
# Запуск из корня проекта: sh deploy/deploy.sh root@185.207.15.187
set -eu
HOST=${1:?Укажите сервер: sh deploy/deploy.sh root@адрес}
KEY=${SSH_KEY:-$HOME/.ssh/bsuir_study}
SSH="ssh -i $KEY -o IdentitiesOnly=yes"
git archive --format=tar HEAD | $SSH "$HOST" 'mkdir -p /opt/leetscience && tar -x -C /opt/leetscience'
$SSH "$HOST" 'cd /opt/leetscience && docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build --remove-orphans && docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --force-recreate --no-deps caddy && docker image prune -f >/dev/null && docker compose -f docker-compose.yml -f docker-compose.prod.yml ps'
