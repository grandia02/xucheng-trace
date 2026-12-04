#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
node --check app/src/main/assets/app.js
for t in tests/*.test.mjs; do node "$t"; done
