# syntax=docker/dockerfile:1

FROM node:24-alpine AS base
WORKDIR /app
RUN corepack enable
COPY package.json yarn.lock .yarnrc.yml ./

# Full toolchain; compose.prod.yml also runs `prisma migrate deploy` from this stage.
FROM base AS build
RUN yarn install --immutable
COPY . .
# prisma.config.ts requires DATABASE_URL even though `prisma generate` never connects.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build yarn build

FROM base AS production-deps
RUN yarn workspaces focus --production

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json ./
COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
# Run node directly so SIGTERM reaches the graceful shutdown handler.
CMD ["node", "--enable-source-maps", "dist/server.js"]
