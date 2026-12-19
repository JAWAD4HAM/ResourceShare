FROM node:24-bookworm-slim AS web-build
WORKDIR /app

COPY package.json package-lock.json ./
COPY server/package.json server/
COPY mobile/package.json mobile/
RUN npm ci --no-audit --no-fund

COPY mobile/ mobile/
COPY server/demo/ server/demo/
RUN CI=1 EXPO_OFFLINE=1 EXPO_NO_DOTENV=1 EXPO_PUBLIC_API_URL=/ \
    npm exec -w mobile -- expo export --platform web --max-workers 2 --output-dir /app/web

FROM node:24-bookworm-slim
WORKDIR /app

COPY package.json package-lock.json ./
COPY server/package.json server/
COPY mobile/package.json mobile/
RUN npm ci -w server --omit=dev --no-audit --no-fund

COPY server/ server/
COPY --from=web-build /app/web /app/web
ENV WEB_DIST=/app/web
WORKDIR /app/server
USER node
EXPOSE 4000
CMD ["sh", "-c", "node setup.js && node seed.js && exec node index.js"]
