# Multi-stage production Dockerfile
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json ./
RUN npm install

COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build
RUN cp src/db/catalog-seed.json dist/db/catalog-seed.json || true

FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3301

COPY package.json ./
RUN npm install --omit=dev

COPY --from=builder /app/dist ./dist
COPY src/db/catalog-seed.json ./dist/db/catalog-seed.json

EXPOSE 3301

CMD ["node", "dist/index.js"]
