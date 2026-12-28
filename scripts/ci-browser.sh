#!/bin/bash
# Installs a browser of Playwright's and its system libraries on GitHub:
#   ci-browser.sh <chromium|webkit>
# A download there can stall for good, so each try has two minutes.
set -u
browser=$1
playwright=node_modules/@playwright/test/cli.js
node=$(command -v node)

# up to three tries of a command
tries() {
  for try in 1 2 3; do
    "$@" && return
    echo "Try $try of 3 failed or took too long"
  done
  return 1
}
# as root, so that the time limit can stop apt too
libraries() {
  sudo dpkg --configure -a
  sudo timeout -k 10 "${LIMIT:-120}" "$node" "$playwright" install-deps "$browser"
}
browser() { timeout -k 10 "${LIMIT:-120}" "$node" "$playwright" install "$browser"; }

tries libraries && tries browser
