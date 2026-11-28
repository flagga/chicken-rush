# Build context: repository root. Node runs the TypeScript sources directly (native type stripping).
FROM node:26.13.1-alpine3.24 AS base
WORKDIR /repo
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY packages/protocol/package.json packages/protocol/
COPY packages/game-core/package.json packages/game-core/
COPY apps/game-server/package.json apps/game-server/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev --workspace @chicken-rush/game-server --include-workspace-root=false
COPY packages/protocol packages/protocol
COPY packages/game-core packages/game-core
COPY apps/game-server apps/game-server
COPY levels levels
USER node
EXPOSE 2567
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:2567/health >/dev/null || exit 1
CMD ["node", "apps/game-server/src/index.ts"]
