# syntax=docker/dockerfile:1.7
# Imagen de producción de TAJI Web: Angular compilado servido por Nginx, que además
# reenvía /api/ al backend por la red privada (misma origen → cookies de sesión válidas).

# ---------- Etapa 1: compilación ----------
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund

COPY . .
# La URL real se escribe al arrancar el contenedor; esta solo satisface el prebuild.
ENV TAJI_API_BASE_URL=http://localhost/api/v1
RUN npm run build

# ---------- Etapa 2: Nginx ----------
FROM nginx:1.29-alpine AS runtime

ENV PORT=8080 \
    TAJI_API_TIMEOUT_MS=30000

COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY docker/15-taji-runtime.envsh /docker-entrypoint.d/15-taji-runtime.envsh
COPY --from=build /app/dist/taji-web/browser /usr/share/nginx/html

RUN chmod +x /docker-entrypoint.d/15-taji-runtime.envsh \
 && rm -f /etc/nginx/conf.d/default.conf /usr/share/nginx/html/config/app-config.json

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/healthz" || exit 1
