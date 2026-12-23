FROM node:24-bookworm-slim AS base
WORKDIR /app
# Prisma's engines need OpenSSL
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY server/prisma server/prisma
COPY client/package.json client/

# Build the web app
FROM base AS web
RUN npm ci
COPY client client
RUN npm run build

# Only what the server needs at run time
FROM base AS dependencies
RUN npm ci --omit=dev --workspace server

FROM base
ENV NODE_ENV=production
COPY --from=dependencies /app/node_modules ./node_modules
COPY server server
COPY --from=web /app/client/dist client/dist
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT ?? 4000}/api/health`).then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Migrations and the seed are both safe to run on every start.
CMD ["sh", "-c", "node server/scripts/prisma.js migrate deploy && node server/prisma/seed.js && exec node server/src/index.js"]
