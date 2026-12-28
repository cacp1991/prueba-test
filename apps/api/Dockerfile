# Multi-stage Dockerfile for NestJS 12 API inside npm workspaces monorepo
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN npm ci --workspace=packages/shared --workspace=apps/api --include-workspace-root

COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build --workspace=packages/shared && npm run build --workspace=apps/api

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN npm ci --omit=dev --workspace=packages/shared --workspace=apps/api --include-workspace-root

COPY --from=builder --chown=node:node /app/packages/shared/dist packages/shared/dist
COPY --from=builder --chown=node:node /app/apps/api/dist apps/api/dist
RUN chown -R node:node /app

USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD sh -c 'wget -qO- http://127.0.0.1:${PORT:-3000}/api/v1/health || exit 1'

CMD ["node", "apps/api/dist/main.js"]
