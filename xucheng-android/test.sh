#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
node --check app/src/main/assets/app.js
node --check app/src/main/assets/v2.js
node --check app/src/main/assets/v3-core.js
node --check app/src/main/assets/v3.js
node --check app/src/main/assets/v31-core.js
node --check app/src/main/assets/v31-ui.js
node --check app/src/main/assets/v50.js
node --check app/src/main/assets/workspace.js
for t in tests/*.test.mjs; do node "$t"; done
