# syntax=docker/dockerfile:1
# Multi-stage build → small runtime image with the standalone Next server,
# the SQL migrations (applied on boot) and a /data volume for the SQLite file.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Build-time placeholder only; real values come from the runtime environment.
ENV DATABASE_URL=file:/tmp/build.db
ENV SKIP_MIGRATIONS=1
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV DATABASE_URL=file:/data/sharehold.db
RUN addgroup -S sharehold && adduser -S sharehold -G sharehold && mkdir -p /data && chown sharehold:sharehold /data
COPY --from=build --chown=sharehold:sharehold /app/.next/standalone ./
COPY --from=build --chown=sharehold:sharehold /app/.next/static ./.next/static
COPY --from=build --chown=sharehold:sharehold /app/public ./public
COPY --from=build --chown=sharehold:sharehold /app/drizzle ./drizzle
USER sharehold
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
