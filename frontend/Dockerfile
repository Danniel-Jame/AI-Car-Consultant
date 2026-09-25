# Production image — serves pre-built Vite assets via nginx.
#
# Pre-requisite: build the frontend locally first:
#   cd frontend && npm install && npm run build
#
# For a full in-Docker build (CI/CD with network access), see Dockerfile.full

FROM nginx:alpine

# Remove default nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Copy custom nginx config (reverse-proxy to backend + SPA fallback)
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy pre-built static assets
COPY dist/ /usr/share/nginx/html/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD wget -qO- http://localhost:80/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
