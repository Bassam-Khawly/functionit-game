#!/usr/bin/env bash
set -euo pipefail

echo "========================================"
echo "  FunctionIT - Desktop Setup Builder"
echo "========================================"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js is not installed. Install Node.js LTS from https://nodejs.org/"
  exit 1
fi

npm install

case "$(uname -s)" in
  Darwin*)
    npm run desktop:build:mac
    ;;
  Linux*)
    npm run desktop:build:linux
    ;;
  *)
    npm run desktop:build:win
    ;;
esac

echo "Done! Check the release/ folder for your installer."
