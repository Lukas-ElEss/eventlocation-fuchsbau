# =============================================================================
# Generischer Dockerfile für die Microservices des EventForum-Stacks.
# Build-Kontext ist immer ./services. Der konkrete Service wird über das
# ARG SERVICE_DIR ausgewählt. Der gemeinsame _shared/-Ordner wird in jedes
# Image mitkopiert.
# =============================================================================

FROM node:22-alpine AS deps
ARG SERVICE_DIR
WORKDIR /app

COPY ${SERVICE_DIR}/package.json ./

RUN --mount=type=cache,target=/root/.npm \
    npm install --omit=dev --no-package-lock


FROM node:22-alpine AS runtime
ARG SERVICE_DIR

ENV NODE_ENV=production \
    PORT=3000

RUN addgroup -g 1001 -S nodejs && \
    adduser  -u 1001 -S nodejs -G nodejs

WORKDIR /app

COPY --from=deps --chown=nodejs:nodejs /app/node_modules ./node_modules

COPY --chown=nodejs:nodejs ${SERVICE_DIR}/package.json ./
COPY --chown=nodejs:nodejs ${SERVICE_DIR}/src ./src
COPY --chown=nodejs:nodejs _shared ./src/_shared

USER nodejs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://localhost:${PORT}/health || exit 1

CMD ["node", "src/server.js"]
