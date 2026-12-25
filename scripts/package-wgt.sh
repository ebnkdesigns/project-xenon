#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"
OUT_WGT="$DIST_DIR/ProjectXenon.wgt"

cd "$ROOT_DIR"

echo "==> Validating config.xml..."
python3 -c "import xml.etree.ElementTree as ET; ET.parse('config.xml'); print('config.xml OK')"

echo "==> Checking JS syntax..."
while IFS= read -r -d '' file; do
  node --check "$file"
done < <(find js -name '*.js' -print0)
echo "All JS files OK"

echo "==> Packaging unsigned .wgt..."
mkdir -p "$DIST_DIR"
rm -f "$OUT_WGT"

zip -r -q "$OUT_WGT" \
  config.xml \
  index.html \
  assets \
  css \
  js \
  -x "*.DS_Store" "*~"

echo "==> Built: $OUT_WGT ($(du -h "$OUT_WGT" | cut -f1))"
unzip -l "$OUT_WGT"
