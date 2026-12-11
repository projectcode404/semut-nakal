# Image produksi Semut Nakal. Bun menjalankan server TypeScript langsung.
# Multi-stage: build client (public/dist) lalu runtime ramping.
# Versi Bun dipin agar cocok dengan pengembangan (1.4.x).
FROM oven/bun:1.4 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Bundle client ke public/dist dengan semua source tersedia.
FROM deps AS builder
WORKDIR /app
COPY . .
ENV NODE_ENV=production
RUN bun run build

# Runtime: hanya dependensi produksi + source (disaring .dockerignore) + hasil build.
FROM oven/bun:1.4 AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile
# .dockerignore mengecualikan node_modules, .env, .git, dan public/dist.
COPY . .
# Ambil hasil build client dari stage builder.
COPY --from=builder /app/public/dist ./public/dist

# Jalankan sebagai user non-root bawaan image oven/bun.
USER bun
# PORT dibaca dari env (.env lewat compose). Default 3210.
CMD ["bun", "run", "server/index.ts"]
