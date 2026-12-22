# Reproducible multi-stage build: no local dist/ required.
#
#   Stage 1 (builder): npm ci + npm run build  → /app/dist
#   Stage 2 (runtime): nginx:alpine serves dist, proxies /api to backend.
#
# VITE_API_URL is intentionally unset so the bundle uses same-origin
# /api/v1, which nginx forwards to the compose `backend` service.

# NOTE: Debian slim (not Alpine) — Vite 8/rolldown needs the glibc native
# binding, which npm skips on musl and breaks `vite build`.
FROM node:22-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
# The Windows-generated lockfile omits non-Windows optional native deps;
# install the exact Linux bindings Vite 8 needs (pinned to the versions in
# package-lock.json).
RUN npm install --no-save --no-audit --no-fund @rolldown/binding-linux-x64-gnu@1.2.9 lightningcss-linux-x64-gnu@1.33.0
COPY . .
RUN npm run build

FROM nginx:alpine

# Remove default nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Copy custom nginx config (reverse-proxy to backend + SPA fallback)
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy built static assets from the builder stage
COPY --from=builder /app/dist/ /usr/share/nginx/html/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:80/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
