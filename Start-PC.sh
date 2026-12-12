#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

REBUILD_FLAG=""
if [[ "${1:-}" == "--rebuild" ]]; then
  REBUILD_FLAG="--rebuild"
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "[ERROR] Node.js / npm is not installed or not on PATH." >&2
  exit 1
fi

NEED_INSTALL=0
NEED_DESKTOP_SETUP=0
NEED_BUILD=0

while IFS='=' read -r key val; do
  case "$key" in
    NEED_INSTALL) NEED_INSTALL="$val" ;;
    NEED_DESKTOP_SETUP) NEED_DESKTOP_SETUP="$val" ;;
    NEED_BUILD) NEED_BUILD="$val" ;;
  esac
done < <(node "scripts/check-desktop-build.cjs" ${REBUILD_FLAG})

if [[ "$NEED_INSTALL" == "1" ]]; then
  echo "Installing app dependencies..."
  npm install
  node "scripts/check-desktop-build.cjs" --touch-root
fi

if [[ "$NEED_DESKTOP_SETUP" == "1" ]]; then
  echo "Installing native desktop runtime..."
  npm run desktop:setup
  node "scripts/check-desktop-build.cjs" --touch-electron
fi

if [[ "$NEED_BUILD" == "1" ]]; then
  echo "Building application bundle..."
  npm run build
fi

if [[ ! -f "dist/index.html" ]]; then
  echo "[ERROR] dist/index.html is missing after build. Aborting launch." >&2
  exit 1
fi

if [[ ! -x "electron/node_modules/.bin/electron" ]]; then
  echo "[ERROR] Electron runtime is missing. Re-run with ./Start-PC.sh --rebuild." >&2
  exit 1
fi

./electron/node_modules/.bin/electron electron
