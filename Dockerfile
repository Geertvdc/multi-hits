# The party server with the web version of the game, for running it online.
# See docs/hosting.md.
FROM node:22-slim AS build
WORKDIR /app
ENV CI=1 EXPO_NO_TELEMETRY=1
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @multi-hits/mobile build:web
# Only what the server needs, with the workspace packages copied in.
RUN pnpm --filter @multi-hits/server deploy --prod --legacy /out

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8787 WEB_ROOT=/app/web
COPY --from=build /out ./
COPY --from=build /app/apps/mobile/dist ./web
USER node
EXPOSE 8787
# Node runs directly, so it hears the signal to stop.
CMD ["node", "--import", "tsx", "src/main.ts"]
