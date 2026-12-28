# Public Supabase settings are compiled into the browser bundle. Backend secrets
# are deliberately absent from all build arguments and are supplied at runtime.
FROM node:22-bookworm-slim AS frontend-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend ./
COPY config /app/config
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_API_BASE_URL="" \
    BACKEND_URL=http://127.0.0.1:8000 \
    NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL} \
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}
RUN test -n "$NEXT_PUBLIC_SUPABASE_URL" && \
    test -n "$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" && \
    npm run build

FROM python:3.11-slim-bookworm AS backend-deps
WORKDIR /build
COPY backend ./backend
RUN python -m venv /opt/venv && \
    /opt/venv/bin/pip install --no-cache-dir ./backend

FROM python:3.11-slim-bookworm AS runtime
RUN apt-get update && \
    apt-get install -y --no-install-recommends ffmpeg libstdc++6 ca-certificates && \
    rm -rf /var/lib/apt/lists/* && \
    groupadd --gid 10001 baatcheet && \
    useradd --uid 10001 --gid 10001 --home-dir /app --no-create-home --shell /usr/sbin/nologin baatcheet
COPY --from=frontend-build /usr/local/bin/node /usr/local/bin/node
COPY --from=backend-deps /opt/venv /opt/venv
WORKDIR /app
COPY --chown=10001:10001 backend ./backend
COPY --chown=10001:10001 config ./config
COPY --chown=10001:10001 scripts/production-app.mjs ./scripts/production-app.mjs
COPY --chown=10001:10001 --from=frontend-build /app/frontend/.next ./frontend/.next
COPY --chown=10001:10001 --from=frontend-build /app/frontend/node_modules ./frontend/node_modules
COPY --chown=10001:10001 --from=frontend-build /app/frontend/public ./frontend/public
COPY --chown=10001:10001 --from=frontend-build /app/frontend/package.json ./frontend/package.json
COPY --chown=10001:10001 --from=frontend-build /app/frontend/next.config.ts ./frontend/next.config.ts
COPY --chown=10001:10001 --from=frontend-build /app/frontend/tsconfig.json ./frontend/tsconfig.json
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PATH=/opt/venv/bin:$PATH \
    HOME=/app \
    PORT=3000
USER 10001:10001
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=8s --start-period=180s --retries=3 \
    CMD ["node", "scripts/production-app.mjs", "health"]
STOPSIGNAL SIGTERM
CMD ["node", "scripts/production-app.mjs"]
