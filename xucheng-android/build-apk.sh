#!/usr/bin/env bash
set -euo pipefail
PROJECT="$(cd "$(dirname "$0")" && pwd)"
BASE="${XUCHENG_BUILD_BASE:-$HOME/.local/share/xucheng-build-base}"
if [[ ! -x "$BASE/bin/build-android.sh" ]]; then
  CANDIDATE="$(cd "$PROJECT/.." && pwd)/xucheng-build-base"
  if [[ -x "$CANDIDATE/bin/build-android.sh" ]]; then BASE="$CANDIDATE"; fi
fi
if [[ ! -x "$BASE/bin/build-android.sh" ]]; then
  echo "Shared XUCHENG Android build base not found." >&2
  echo "Install it once: ./install.sh from the xucheng-build-base directory" >&2
  exit 3
fi
exec "$BASE/bin/build-android.sh" "$PROJECT"
