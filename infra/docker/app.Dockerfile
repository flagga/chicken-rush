# Single deployable image: SPA + Laravel (FrankenPHP) + game server (Node) on one HTTP port.
# Build context: repository root. For mittwald build with --platform linux/amd64.

FROM composer:2.10.3 AS composer
FROM node:26.13.1-alpine3.24 AS node

# --- SPA build (platform-independent output, so it runs natively on the build machine)
FROM --platform=$BUILDPLATFORM node:26.13.1-alpine3.24 AS web-build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/protocol/package.json packages/protocol/
COPY packages/game-core/package.json packages/game-core/
COPY apps/game-server/package.json apps/game-server/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @chicken-rush/web --include-workspace-root
COPY tsconfig.base.json ./
COPY packages packages
COPY levels levels
COPY assets assets
COPY scripts/assets scripts/assets
COPY apps/web apps/web
RUN node scripts/assets/build-atlas.ts && node scripts/assets/build-level-art.ts && node scripts/assets/copy-audio.ts && node scripts/assets/list-story-art.ts && npm run build -w @chicken-rush/web

# --- game server runtime dependencies (target platform, in case an optional native module is picked up)
FROM node AS game-deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/protocol/package.json packages/protocol/
COPY packages/game-core/package.json packages/game-core/
COPY apps/game-server/package.json apps/game-server/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev --workspace @chicken-rush/game-server --include-workspace-root=false

# --- PHP dependencies (pure PHP, platform-independent)
FROM --platform=$BUILDPLATFORM composer:2.10.3 AS php-deps
WORKDIR /repo/apps/api
COPY apps/api/composer.json apps/api/composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction --ignore-platform-req=ext-*

# --- shared runtime base
FROM dunglas/frankenphp:1.14.0-php8.4-alpine AS base
# libatomic/libstdc++: runtime libraries of the copied Node binary (libatomic is needed on amd64 only).
RUN apk add --no-cache su-exec libatomic libstdc++ \
 && install -d -o www-data -g www-data /var/lib/chicken-rush /data/caddy /config/caddy
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=composer /usr/bin/composer /usr/local/bin/composer
ENV PORT=8080 \
    APP_ENV=production \
    APP_DEBUG=false \
    LOG_CHANNEL=stderr \
    DB_CONNECTION=sqlite \
    DB_DATABASE=/var/lib/chicken-rush/database.sqlite \
    GAME_HOST=127.0.0.1 \
    COMPOSER_HOME=/tmp/composer
COPY infra/app/Caddyfile /etc/frankenphp/Caddyfile
COPY infra/app/entrypoint.sh /usr/local/bin/chicken-rush
WORKDIR /repo
EXPOSE 8080
VOLUME /var/lib/chicken-rush
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" >/dev/null && wget -qO- "http://127.0.0.1:${PORT}/game/health" >/dev/null || exit 1
ENTRYPOINT ["chicken-rush"]

# --- development: sources are bind-mounted by compose.dev.yaml (run `scripts/php.sh composer install` first)
FROM base AS dev
ENV APP_ENV=local APP_DEBUG=true GAME_WATCH=1

# --- production image
FROM base AS prod
COPY --from=game-deps /repo/node_modules node_modules
COPY package.json ./
COPY packages/protocol packages/protocol
COPY packages/game-core packages/game-core
COPY apps/game-server apps/game-server
COPY levels levels
COPY --from=web-build /repo/apps/web/dist apps/web/dist
COPY --from=php-deps /repo/apps/api/vendor apps/api/vendor
COPY apps/api apps/api
RUN cd apps/api \
 && composer dump-autoload --optimize --no-dev --no-interaction \
 && php artisan package:discover --no-interaction \
 && chown -R www-data:www-data storage bootstrap/cache
ARG VERSION=dev
ENV APP_VERSION=$VERSION
LABEL org.opencontainers.image.title="chicken-rush" org.opencontainers.image.version=$VERSION
