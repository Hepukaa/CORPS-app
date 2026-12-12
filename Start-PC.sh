#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [ ! -d "node_modules" ]; then
  echo "Installing app dependencies..."
  npm install
fi
if [ ! -d "electron/node_modules" ]; then
  echo "Installing native desktop runtime..."
  npm run desktop:setup
fi
if [ ! -f "dist/index.html" ]; then
  echo "Building application bundle..."
  npm run build
fi
npm --prefix electron start
