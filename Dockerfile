# Stage 1: Build static frontend assets
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json ./
RUN npm install --legacy-peer-deps --no-audit --no-fund

COPY . .
ENV NODE_ENV=production
RUN npm run build

# Stage 2: Minimal production runtime for Google Cloud Run
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

COPY package.json ./
RUN npm install --omit=dev --legacy-peer-deps --no-audit --no-fund

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public/engine ./public/engine
COPY --from=builder /app/public/ios ./public/ios
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/src/utils ./src/utils

USER node
EXPOSE 8080

CMD ["./node_modules/.bin/tsx", "server.ts"]
