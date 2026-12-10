# syntax=docker/dockerfile:1
# Vizo API + worker image (same image, different command). The build context is the REPO ROOT:
#   docker build -f apps/api/Dockerfile -t vizo-api .
# (apps/api/Dockerfile.dockerignore keeps the context small.)

FROM node:22-alpine AS build
WORKDIR /repo
RUN corepack enable
# 1. manifests only -> this layer is cached until a dependency changes
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
# the lockfile also lists the mobile app; only its manifest is needed, and `--filter` never installs its dependencies
COPY apps/mobile/package.json apps/mobile/
RUN pnpm install --frozen-lockfile --filter "@vizo/api..."
# 2. sources -> bundle (@vizo/shared is inlined by tsup), then a production-only node_modules
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @vizo/api build \
 && pnpm --filter @vizo/api deploy --prod --legacy /out

FROM node:22-alpine
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /out/package.json ./
COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /out/dist ./dist
USER node
EXPOSE 3000
# the worker service overrides CMD and disables this check (it serves no HTTP)
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health" || exit 1
CMD ["node", "dist/server.js"]
