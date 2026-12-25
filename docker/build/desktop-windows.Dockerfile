# Tauri Windows build (x86_64-pc-windows-msvc), cross-compiled with
# cargo-xwin, which downloads the Windows SDK and CRT on first use
FROM node:26.12.1-slim
# the same first layer in every node-based build image, so it is shared
RUN npm install -g pnpm@12.15.0 && pnpm config set --global store-dir /pnpm/store
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl rsync clang lld llvm nsis \
  && rm -rf /var/lib/apt/lists/*
ENV RUSTUP_HOME=/usr/local/rustup CARGO_HOME=/usr/local/cargo \
    PATH=/usr/local/cargo/bin:$PATH
RUN curl -fsSL https://sh.rustup.rs | sh -s -- -y --no-modify-path \
    --profile minimal --default-toolchain 1.99.1 \
    --target x86_64-pc-windows-msvc
RUN cargo install cargo-xwin --version 0.24.2 --locked \
  && rm -rf /usr/local/cargo/registry
# the user accepted the Windows SDK and CRT licence (2026-12-23)
ENV XWIN_ACCEPT_LICENSE=1 XWIN_CACHE_DIR=/xwin-cache
