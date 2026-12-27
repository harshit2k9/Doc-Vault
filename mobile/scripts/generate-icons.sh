#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm install --no-save --no-package-lock sharp
node scripts/generate-icons.mjs
