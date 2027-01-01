#!/usr/bin/env bash
#
# Build the simulator and publish the single file artifact.
#
#   ./deploy/publish.sh                       # build only, artifact left in dist/
#   ./deploy/publish.sh /var/www/simu-public  # build, then install <dir>/index.html
#
# The build is one self contained file (no external assets), so it can be
# served from any subdirectory - e.g. https://games.aetherkey.pro/simu/ - with
# no base path or rewrite rules needed.
#
# The script refuses to publish back into the checkout: that is what used to
# overwrite index.html with the build output and break `npm run build`.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="${1:-}"

cd "$ROOT"

echo "==> installing dependencies"
npm ci

echo "==> building"
npm run build

ARTIFACT="$ROOT/dist/index.html"
if [[ ! -f "$ARTIFACT" ]]; then
  echo "build finished but $ARTIFACT is missing" >&2
  exit 1
fi

if [[ -z "$TARGET" ]]; then
  echo "==> built $ARTIFACT ($(du -h "$ARTIFACT" | cut -f1))"
  echo "    pass a directory to install it: ./deploy/publish.sh /var/www/simu-public"
  exit 0
fi

mkdir -p "$TARGET"
TARGET_ABS="$(cd "$TARGET" && pwd)"

if [[ "$TARGET_ABS" == "$ROOT" ]]; then
  echo "refusing to publish into the source checkout ($ROOT)." >&2
  echo "point nginx at dist/ instead, or publish to a separate directory." >&2
  exit 1
fi

install -m 0644 "$ARTIFACT" "$TARGET_ABS/index.html"
echo "==> published $TARGET_ABS/index.html ($(du -h "$ARTIFACT" | cut -f1))"
