#!/bin/sh
# Starts Laravel/SPA (FrankenPHP) and the game server (Node) in one container and stops both if either dies.
set -eu
DATA_DIR=/var/lib/chicken-rush

if [ "$(id -u)" = "0" ]; then
  # Hosted volumes are often root-owned; hand them to the unprivileged runtime user, then drop privileges.
  mkdir -p "$DATA_DIR"
  chown -R www-data:www-data "$DATA_DIR" /repo/apps/api/storage /repo/apps/api/bootstrap/cache
  exec su-exec www-data "$0" "$@"
fi

# Secrets: use the environment if set, otherwise generate once and keep them on the volume.
if [ -z "${APP_KEY:-}" ]; then
  [ -f "$DATA_DIR/app_key" ] || echo "base64:$(head -c 32 /dev/urandom | base64)" > "$DATA_DIR/app_key"
  APP_KEY="$(cat "$DATA_DIR/app_key")"
  export APP_KEY
fi
if [ -z "${GAME_SERVICE_SECRET:-}" ]; then
  [ -f "$DATA_DIR/game_service_secret" ] || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n' > "$DATA_DIR/game_service_secret"
  GAME_SERVICE_SECRET="$(cat "$DATA_DIR/game_service_secret")"
  export GAME_SERVICE_SECRET
fi
if [ -z "${ADMIN_PASSWORD:-}" ]; then
  if [ ! -f "$DATA_DIR/admin_password" ]; then
    head -c 12 /dev/urandom | base64 | tr -d '/+=' > "$DATA_DIR/admin_password"
    # Printed once, on first start only, so the operator can log in at /admin.
    echo "chicken-rush: ADMIN_PASSWORD not set, generated one: $(cat "$DATA_DIR/admin_password")" >&2
  fi
  ADMIN_PASSWORD="$(cat "$DATA_DIR/admin_password")"
  export ADMIN_PASSWORD
fi
chmod 600 "$DATA_DIR/app_key" "$DATA_DIR/game_service_secret" "$DATA_DIR/admin_password" 2>/dev/null || true

DB_FILE="${DB_DATABASE:-$DATA_DIR/database.sqlite}"
[ -f "$DB_FILE" ] || touch "$DB_FILE"
cd /repo/apps/api
php artisan migrate --force --no-interaction
php artisan config:cache --no-interaction >/dev/null
cd /repo

if [ "${GAME_WATCH:-0}" = "1" ]; then
  node --watch apps/game-server/src/index.ts &
else
  node apps/game-server/src/index.ts &
fi
GAME_PID=$!
frankenphp run --config /etc/frankenphp/Caddyfile &
WEB_PID=$!

# `kill -0` still succeeds for an exited but unreaped child (zombie), so read the process state instead.
alive() {
  state=$(awk '{print $3}' "/proc/$1/stat" 2>/dev/null) || return 1
  [ -n "$state" ] && [ "$state" != "Z" ]
}

STOPPING=0
trap 'STOPPING=1; kill -TERM "$GAME_PID" "$WEB_PID" 2>/dev/null || true' TERM INT
while [ "$STOPPING" = "0" ] && alive "$GAME_PID" && alive "$WEB_PID"; do
  sleep 1
done
kill -TERM "$GAME_PID" "$WEB_PID" 2>/dev/null || true
wait || true
if [ "$STOPPING" = "1" ]; then exit 0; fi
echo "chicken-rush: a process exited unexpectedly, stopping container" >&2
exit 1
