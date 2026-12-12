#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v npm >/dev/null 2>&1; then
  echo "[ERROR] Node.js / npm is not installed or not on PATH." >&2
  exit 1
fi

if [ ! -x "node_modules/.bin/vite" ]; then
  echo "Installing app dependencies..."
  npm install
fi

if [ ! -x "electron/node_modules/.bin/electron" ]; then
  echo "Installing native desktop runtime..."
  npm run desktop:setup
fi

if [ ! -f "dist/index.html" ]; then
  echo "Building application bundle..."
  npm run build
fi

if [ ! -f "dist/index.html" ]; then
  echo "[ERROR] dist/index.html is missing after build. Aborting launch." >&2
  exit 1
fi

npm --prefix electron start
