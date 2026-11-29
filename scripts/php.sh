#!/bin/sh
# Runs a command in the Laravel app without local PHP, e.g.:
#   scripts/php.sh php artisan test
#   scripts/php.sh composer require vendor/package
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
docker build -q --target base -f "$ROOT/infra/docker/app.Dockerfile" -t chicken-rush-php "$ROOT" >/dev/null
exec docker run --rm -i --entrypoint "" -u "$(id -u):$(id -g)" -e COMPOSER_HOME=/tmp/composer -e DB_DATABASE=/tmp/dev.sqlite \
  -v "$ROOT:/repo" -w /repo/apps/api chicken-rush-php "$@"
