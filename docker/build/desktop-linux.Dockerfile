# Tauri Linux build. Ubuntu 22.04 (glibc 2.35) is the oldest system the
# binary, .deb and AppImage run on, and it matches the WSL host.
FROM ubuntu:22.04
ARG DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential ca-certificates curl wget file rsync xdg-utils \
    libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev \
    libxdo-dev libssl-dev libasound2-dev \
  && rm -rf /var/lib/apt/lists/*
# Node and npm from the same image the web build uses
COPY --from=node:26.12.1-slim /usr/local/ /usr/local/
RUN npm install -g pnpm@12.15.0 && pnpm config set --global store-dir /pnpm/store
ENV RUSTUP_HOME=/usr/local/rustup CARGO_HOME=/usr/local/cargo \
    PATH=/usr/local/cargo/bin:$PATH
RUN curl -fsSL https://sh.rustup.rs | sh -s -- -y --no-modify-path \
    --profile minimal --default-toolchain 1.99.1
# linuxdeploy and its plugins are AppImages; a container has no FUSE
ENV APPIMAGE_EXTRACT_AND_RUN=1
