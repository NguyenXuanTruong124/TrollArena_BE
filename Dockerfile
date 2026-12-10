# Stage 1: Build
FROM node:24-slim AS builder

WORKDIR /app

# Cài OpenSSL cho Prisma
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Cài dependencies (tận dụng layer cache)
COPY package*.json ./
RUN npm ci

# Copy Prisma schema và generate Prisma Client
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npx prisma generate

# Copy toàn bộ source code và build NestJS
COPY . .
RUN npm run build

# Stage 2: Production runtime (không dùng Nginx, chạy trực tiếp bằng Node.js)
FROM node:24-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

# Cài OpenSSL runtime cho Prisma Client
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Chỉ cài production dependencies
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy Prisma Client đã generate và build output từ builder
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma

# Chạy dưới user không có quyền root để tăng bảo mật
USER node

EXPOSE 3000

CMD ["node", "dist/main"]
