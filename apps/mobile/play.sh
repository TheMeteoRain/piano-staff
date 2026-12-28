#!/bin/sh
# Builds the file Google Play takes (.aab), signed with the upload key:
#   play.sh <keystore> <key alias> <where to put it>
# Run it in a terminal: it asks for the key's password. Google Play takes only
# a VERSION_CODE higher than every one before it: VERSION_CODE=120 play.sh …
set -eu
[ $# = 3 ] || { sed -n 2,6p "$0"; exit 1; }
store=$(realpath "$1") alias=$2 out=$(realpath -m "$3")
trap 'stty echo 2>/dev/null || true' EXIT
printf 'Password of the key: '
stty -echo 2>/dev/null || true
read -r password
stty echo 2>/dev/null || true
echo
# a wrong password is told now, not after the build
STORE_PASSWORD=$password keytool -list -keystore "$store" -alias "$alias" \
  -storepass:env STORE_PASSWORD
cd "$(dirname "$0")"
# the name in Play Console tells a build made by hand from GitHub's
VERSION_NAME=$(node -p 'require("../../package.json").version')
[ -n "${GITHUB_ACTIONS:-}" ] || VERSION_NAME=$VERSION_NAME-manual
export VERSION_NAME
APP_ID=fi.akash.piano.twa ns build android --release --aab \
  --key-store-path "$store" --key-store-password "$password" \
  --key-store-alias "$alias" --key-store-alias-password "$password" \
  --copy-to "$out"
