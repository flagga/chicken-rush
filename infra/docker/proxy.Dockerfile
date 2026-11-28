# Build context: repository root. Builds the Vue SPA and serves it with Caddy.
FROM node:26.13.1-alpine3.24 AS web-build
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
COPY apps/web apps/web
RUN npm run build -w @chicken-rush/web

FROM caddy:2.11.9-alpine
COPY infra/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web-build /repo/apps/web/dist /srv/web
