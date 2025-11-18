FROM node:20-alpine

WORKDIR /app

# Copiar package files
COPY package*.json ./

# Copiar código-fonte primeiro
COPY src ./src
COPY tsconfig.json ./

# Install dependencies (vai rodar prepare e build)
RUN npm ci

# Copiar resto dos arquivos
COPY .env* ./

# Expor porta SSE
EXPOSE 3100

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3100/health || exit 1

# Comando: rodar SSE wrapper
CMD ["npm", "run", "sse"]
