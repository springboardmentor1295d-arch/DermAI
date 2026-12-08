# Multi-stage build for DermAI React/Vite Frontend
# Stage 1: Build static assets
FROM node:20-alpine AS build

WORKDIR /app

# Install dependencies first for layer caching
COPY package*.json ./
RUN npm ci

# Copy frontend source and build production dist/
# Leave VITE_API_URL empty so requests use relative /api/* paths proxied by Nginx
ARG VITE_API_URL=""
ARG VITE_MAX_UPLOAD_MB="10"
ENV VITE_API_URL=$VITE_API_URL \
    VITE_MAX_UPLOAD_MB=$VITE_MAX_UPLOAD_MB

COPY . .
RUN npm run build

# Stage 2: Serve static assets + reverse-proxy /api and /health to backend
FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:80/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
