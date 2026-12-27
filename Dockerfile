# DevBoard single-service image: API + built Vue app on one port.
# Build from the repo root:  docker build -t devboard .
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY apps apps
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY apps/api/package.json apps/api/
WORKDIR /app/apps/api
EXPOSE 4000
# Seed the demo account (idempotent), then start.
CMD ["sh", "-c", "node dist/seed.js && node dist/index.js"]
