# syntax=docker/dockerfile:1
# Multi-stage build → small runtime image with the standalone Next server,
# the SQL migrations (applied on boot) and a /data volume for the SQLite file.

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Workspace manifests must be present for `npm ci` to link them.
COPY packages/core/package.json ./packages/core/
RUN npm ci

FROM node:24-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# The image runs the self-contained server (.next/standalone/server.js), not `next start`.
ENV NEXT_OUTPUT=standalone
# Build-time placeholder only; real values come from the runtime environment.
ENV DATABASE_URL=file:/tmp/build.db
ENV SKIP_MIGRATIONS=1
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
# Only for log timestamps: "today" and "this month" follow each household's own time zone
# (Settings → Household), whatever the container's clock says.
# Change it at build time (--build-arg TZ=Europe/London) or at run time (-e TZ=…, as docker-compose does).
ARG TZ=Asia/Kolkata
ENV TZ=${TZ}
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV DATABASE_URL=file:/data/wepaid.db
# tzdata: Node's own ICU data already honours TZ; this makes the OS (logs, `date`) agree.
RUN apk add --no-cache tzdata \
  && addgroup -S wepaid && adduser -S wepaid -G wepaid && mkdir -p /data && chown wepaid:wepaid /data
COPY --from=build --chown=wepaid:wepaid /app/.next/standalone ./
COPY --from=build --chown=wepaid:wepaid /app/.next/static ./.next/static
COPY --from=build --chown=wepaid:wepaid /app/public ./public
COPY --from=build --chown=wepaid:wepaid /app/drizzle ./drizzle
# `docker compose exec wepaid node scripts/backup.mjs`: a safe snapshot of /data/wepaid.db (see README).
COPY --from=build --chown=wepaid:wepaid /app/scripts/backup.mjs ./scripts/backup.mjs
USER wepaid
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
