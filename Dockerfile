# No VITE_SECUREOPS_API_BASE_URL: the dashboard calls the API on its own origin.
FROM node:22-bookworm-slim AS dashboard

WORKDIR /dashboard

COPY apps/dashboard/package.json apps/dashboard/package-lock.json ./
RUN npm ci

COPY apps/dashboard ./
RUN npm run build

FROM node:22-bookworm-slim AS build

WORKDIR /app

# better-sqlite3 13.2.0 uses node-gyp when a prebuilt binary is unavailable.
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build:api

FROM node:22-bookworm-slim AS runtime

WORKDIR /app

COPY --from=build /app/package.json ./
COPY --from=build /app/package-lock.json ./
COPY --from=build /app/drizzle.config.ts ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/drizzle ./drizzle
COPY --from=dashboard /dashboard/dist ./dist/dashboard

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    SECUREOPS_DB_PATH=/data/secureops.db

EXPOSE 3001

# Railway attaches the persistent volume before starting this command.
CMD ["sh", "-c", "npm run db:migrate && exec npm start"]
