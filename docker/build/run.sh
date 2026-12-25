#!/bin/sh
# Builds one target inside its docker/build image (compose.yaml). The repo is
# bind-mounted at /src and copied into the container's own working copy at
# /work, a named volume that keeps the container's node_modules and build
# output between runs, so the host's node_modules are never read or written.
# The result is copied back to the repo's usual output path, owned by the
# repo's owner.
set -eu
target=$1
owner=$(stat -c %u:%g /src)

# excluded paths are also kept in /work, which is what caches them
rsync -a --delete \
  --exclude=.git --exclude=node_modules --exclude=dist --exclude=dist-tauri \
  --exclude=target --exclude=coverage --exclude=test-results \
  --exclude=playwright-report --exclude=/.omr-captures --exclude=.env \
  --exclude=/penpot \
  --exclude=/apps/mobile/platforms --exclude=/apps/mobile/hooks \
  /src/ /work/
cd /work
pnpm install --frozen-lockfile --config.confirmModulesPurge=false

# copies /work/$1 to /src/$1; directories it creates belong to the owner
out() {
  dir=/src
  for part in $(dirname "$1" | tr / ' '); do
    dir=$dir/$part
    [ -d "$dir" ] || { mkdir "$dir" && chown "$owner" "$dir"; }
  done
  rsync -a --delete --chown="$owner" "/work/$1" "$dir/"
  echo "built: $1"
}

tauri=apps/desktop/src-tauri/target
# With the signing key the desktop app is built for release: signed, and
# updating itself from then on. Without it, the app never updates itself.
release=
if [ -n "${TAURI_SIGNING_PRIVATE_KEY:-}" ]; then
  release="--config src-tauri/tauri.release.conf.json"
  if grep -q '"pubkey": ""' apps/desktop/src-tauri/tauri.release.conf.json; then
    echo "tauri.release.conf.json has no public key (docs/desktop-updates.md)" >&2
    exit 1
  fi
fi
# signs the installers of this version, when it is a release build
sign() {
  [ -n "$release" ] || return 0
  version=$(node -p 'require("./package.json").version')
  public_key=$(node -p 'require("./apps/desktop/src-tauri/tauri.release.conf.json").plugins.updater.pubkey')
  cargo run --release --locked --manifest-path apps/desktop/update-signer/Cargo.toml -- \
    sign "$public_key" "$version" "$1"/*"_${version}_"*"$2"
}
case $target in
  web)
    pnpm build
    out apps/web/dist
    ;;
  desktop-linux)
    # a version like 1.0.0-beta1: .rpm doesn't allow it, and .deb counts it as
    # newer than 1.0.0
    case $(node -p 'require("./package.json").version') in
      *-*) bundles="--bundles appimage" ;;
      *) bundles= ;;
    esac
    pnpm --filter desktop tauri build $bundles $release
    # the AppImage once more, with the licences of the system libraries the
    # first one carries
    node scripts/appimage-licences.ts \
      "$tauri/release/bundle/appimage/Musical Sight.AppDir" $tauri/appimage-licences
    pnpm --filter desktop tauri bundle --bundles appimage $release \
      --config "/work/$tauri/appimage-licences/tauri.json"
    sign $tauri/release/bundle/appimage .AppImage
    out $tauri/release/app
    out $tauri/release/bundle
    ;;
  desktop-windows)
    win=$tauri/x86_64-pc-windows-msvc/release
    pnpm --filter desktop tauri build --runner cargo-xwin \
      --target x86_64-pc-windows-msvc --bundles nsis $release
    sign $win/bundle/nsis -setup.exe
    out $win/app.exe
    out $win/bundle
    ;;
  android)
    (cd apps/mobile && ns build android)
    out apps/mobile/platforms/android/app/build/outputs/apk
    ;;
  *)
    echo "unknown target: $target" >&2
    exit 1
    ;;
esac
