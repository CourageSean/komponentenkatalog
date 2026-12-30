# syntax=docker/dockerfile:1

# Cache Components need Node.js at runtime, Bun only installs and bundles
FROM node:26-alpine AS build
COPY --from=oven/bun:1.5.0-alpine /usr/local/bin/bun /usr/local/bin/bun
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
ARG VERSION
# with the same key for every version, forms opened before an update can still be sent
RUN --mount=type=secret,id=actions-key,env=NEXT_SERVER_ACTIONS_ENCRYPTION_KEY VERSION=$VERSION bun run build
RUN bun build scripts/migrate.ts scripts/seed.ts --target=bun --outdir=dist/scripts

FROM oven/bun:1.5.0-alpine AS migrate
WORKDIR /app
COPY --from=build /app/dist/scripts ./scripts
COPY --from=build /app/drizzle ./drizzle
USER bun
CMD ["bun", "scripts/migrate.js"]

FROM node:26-alpine AS app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build /app/.next/standalone ./
USER node
EXPOSE 3000
CMD ["node", "server.js"]
