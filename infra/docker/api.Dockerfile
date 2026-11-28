# Build context: repository root.
FROM composer:2.10.3 AS composer

FROM dunglas/frankenphp:1.14.0-php8.4-alpine AS base
WORKDIR /repo/apps/api
ENV DB_CONNECTION=sqlite \
    DB_DATABASE=/var/lib/chicken-rush/database.sqlite \
    LOG_CHANNEL=stderr \
    COMPOSER_HOME=/tmp/composer
COPY --from=composer /usr/bin/composer /usr/local/bin/composer
COPY infra/frankenphp/Caddyfile /etc/frankenphp/Caddyfile
COPY infra/docker/api-entrypoint.sh /usr/local/bin/api-entrypoint
RUN install -d -o www-data -g www-data /var/lib/chicken-rush /data/caddy /config/caddy
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8000/api/health >/dev/null || exit 1

# Development: source is bind-mounted by compose.dev.yaml.
FROM base AS dev
ENV APP_ENV=local APP_DEBUG=true
CMD ["api-entrypoint"]

FROM base AS prod
ENV APP_ENV=production APP_DEBUG=false
COPY apps/api/composer.json apps/api/composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction
COPY apps/api/ ./
COPY packages/protocol/data /repo/packages/protocol/data
COPY packages/protocol/schema /repo/packages/protocol/schema
COPY levels /repo/levels
RUN composer dump-autoload --optimize --no-dev \
 && chown -R www-data:www-data storage bootstrap/cache
USER www-data
CMD ["api-entrypoint"]
