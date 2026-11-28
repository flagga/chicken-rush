#!/bin/sh
set -e
# The SQLite file lives on a persistent volume; create it on first start, then migrate.
DB_FILE="${DB_DATABASE:-/var/lib/chicken-rush/database.sqlite}"
[ -f "$DB_FILE" ] || touch "$DB_FILE"
php artisan migrate --force --no-interaction
php artisan config:cache
exec frankenphp run --config /etc/frankenphp/Caddyfile
