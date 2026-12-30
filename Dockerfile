FROM node:22-slim AS base

# Install system FFmpeg & FFprobe (reliable Linux binaries with full codec/font support)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    fonts-dejavu-core \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy workspace manifests first for layer caching
COPY package.json package-lock.json ./
COPY server/package.json ./server/package.json
COPY client/package.json ./client/package.json

RUN npm ci --no-audit --no-fund

# Copy application source
COPY server ./server
COPY client ./client
COPY samples ./samples
COPY vitest.config.ts ./

# Build both backend (server/dist) and frontend (client/dist)
RUN npm run build

# Ensure runtime storage directories exist
RUN mkdir -p /app/data/uploads /app/data/store /app/data/thumbnails /app/tmp

ENV NODE_ENV=production
ENV PORT=10000
ENV FFMPEG_PATH=/usr/bin/ffmpeg
ENV FFPROBE_PATH=/usr/bin/ffprobe

EXPOSE 10000

CMD ["npm", "start"]
