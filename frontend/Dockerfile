# Sprint 10 "production deployment". The built app is static files (Vite
# output) served by nginx, with an SPA fallback (a client-side route like
# /admin/reports must not 404 on a hard refresh) and a reverse proxy for
# `/api` — the frontend calls a relative `/api/v1/...` baseURL
# (src/services/api.ts, src/services/portalApi.ts) and relies on
# same-origin proxying to reach the backend, exactly the way
# vite.config.ts's own dev-server proxy already works locally. nginx.conf
# is this container's equivalent of that dev proxy — see its own comment
# for how to point it at the real backend host in production.
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS runtime
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://localhost/ || exit 1

EXPOSE 80
