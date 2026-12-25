# Web build: Node and pnpm at the versions in .tool-versions
FROM node:26.12.1-slim
# the same first layer in every node-based build image, so it is shared
RUN npm install -g pnpm@12.15.0 && pnpm config set --global store-dir /pnpm/store
RUN apt-get update && apt-get install -y --no-install-recommends rsync \
  && rm -rf /var/lib/apt/lists/*
