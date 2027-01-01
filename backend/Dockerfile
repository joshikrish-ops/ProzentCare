# Sprint 10 "production deployment" — a multi-stage build so the runtime
# image carries only production dependencies and compiled JS, never the
# TypeScript source, dev tooling, or test suites. Node 22 matches
# backend-ci.yml's own node-version, so "works in CI" and "works in this
# image" are the same runtime.

# --- build stage --------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# --- runtime stage -------------------------------------------------------
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist ./dist

# Uploaded attachments (utils/storage.ts's LocalDiskStorageProvider) live
# under UPLOAD_DIR — a named volume should be mounted here in production
# (see docs/deployment.md); this just ensures the directory exists and is
# writable by the non-root user below even if no volume is mounted yet.
RUN mkdir -p uploads

# Run as a non-root, unprivileged user rather than node:22-alpine's default
# root — standard container-hardening practice this app had no reason to
# skip. The "node" user/group already exist in the base image.
RUN chown -R node:node /app
USER node

EXPOSE 4000

# Hits the same /health route Sprint 1 built specifically to answer
# "is this instance up" without touching the database (app.ts) — exactly
# what a container healthcheck/orchestrator readiness probe wants.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "require('http').get('http://localhost:4000/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"

CMD ["node", "dist/server.js"]
