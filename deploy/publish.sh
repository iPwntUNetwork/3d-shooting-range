#!/usr/bin/env bash
#
# One command deploy: install dependencies, build, and put the single file
# build where the web server can serve it.
#
#   ./deploy/publish.sh                 # -> ./index.html  (repo root is the web root)
#   ./deploy/publish.sh /some/webroot   # -> /some/webroot/index.html
#
# The build is one self contained file (all JS, CSS and the rocket sample
# inlined), so it works from any directory, including a subpath such as
# https://games.aetherkey.pro/simu/ - no base path, no rewrite rules.
#
# `index.html` is generated and gitignored; the source entry is `app.html`, so
# publishing can never overwrite the file the build needs.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="${1:-$ROOT}"

cd "$ROOT"

echo "==> installing dependencies"
npm ci

echo "==> building"
npm run build

ARTIFACT="$(ls "$ROOT"/dist/app.html "$ROOT"/dist/index.html 2>/dev/null | head -1 || true)"
if [[ -z "$ARTIFACT" ]]; then
  echo "build finished but no dist/*.html was produced" >&2
  exit 1
fi

mkdir -p "$TARGET"
install -m 0644 "$ARTIFACT" "$TARGET/index.html"

echo "==> published $TARGET/index.html ($(du -h "$ARTIFACT" | cut -f1))"
if [[ "$(cd "$TARGET" && pwd)" == "$ROOT" ]]; then
  echo "    served straight from this directory, entry point app.html stays untouched"
else
  echo "    point your web server at $TARGET"
fi
