#!/usr/bin/env bash
# build.sh — Compile the Rust/WASM module and place the output inside the
#             extension folder so Chrome can load it as an unpacked extension.
#
# Usage:
#   chmod +x build.sh
#   ./build.sh            # release build (default)
#   ./build.sh --dev      # debug build (faster compile, larger WASM)
set -euo pipefail

MODE="release"
WASM_PACK_FLAGS=""

for arg in "$@"; do
  case "$arg" in
    --dev)
      MODE="dev"
      WASM_PACK_FLAGS="--dev"
      ;;
  esac
done

echo "=== Building WASM module (mode: $MODE) ==="

wasm-pack build \
  --target web \
  --out-dir extension/js/wasm \
  --no-typescript \
  $WASM_PACK_FLAGS

# wasm-pack copies the project README into the output folder; the extension
# doesn't need it, and it would otherwise end up in the packaged zip.
rm -f extension/js/wasm/README.md

echo ""
echo "=== Build complete ==="
echo ""
echo "Load the extension in Chrome:"
echo "  1. Open chrome://extensions/"
echo "  2. Enable 'Developer mode' (top-right toggle)"
echo "  3. Click 'Load unpacked' and select the 'extension/' folder"
echo ""
echo "To reload after code changes:"
echo "  • Rust changes  → run ./build.sh again, then click the reload icon"
echo "  • JS/CSS changes → click the reload icon (no rebuild needed)"
