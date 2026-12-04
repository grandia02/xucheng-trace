#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="${XUCHENG_LLAMA_SRC:-$ROOT/third_party/llama.cpp}"
PIN=d3bd7193ba66c15963fd1c59448f22019a8caf6e
if [ ! -d "$DEST/.git" ]; then
  mkdir -p "$(dirname "$DEST")"
  git clone --depth 1 --branch b5092 https://github.com/ggml-org/llama.cpp.git "$DEST"
fi
test "$(git -C "$DEST" rev-parse HEAD)" = "$PIN"
test -s "$DEST/include/llama.h"
echo "Verified llama.cpp $PIN at $DEST"
