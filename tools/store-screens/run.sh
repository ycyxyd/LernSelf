#!/bin/bash
# Store-Screenshots neu erzeugen (Linux/macOS, Python-venv mit den Server-Abhängigkeiten, Node mit Playwright).
# Aufruf aus dem Repo:  tools/store-screens/run.sh
# Ergebnis: store/images/ (JPEG). Die Lernpfade kommen aus demo_llm.py (feste Inhalte in drei Sprachen).
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"; TMP="$(mktemp -d)"
(cd "$ROOT/web" && npm run build >/dev/null)
python "$HERE/demo_llm.py" 8191 0.1 & LLM=$!
(cd "$ROOT/server" && LERNSELF_DATA_DIR="$TMP/data" PORT=8090 LERNSELF_COMMERCIAL=true TUTOR_BACKEND=openai PATHS_BACKEND=openai \
  LLM_BASE_URL=http://127.0.0.1:8191 LLM_MODEL=demo OPERATOR_NAME="Muster Lernen GmbH (Beispiel)" \
  OPERATOR_ADDRESS="Musterstraße 1, 44135 Dortmund" OPERATOR_EMAIL="kontakt@example.de" python -m lernself) & SRV=$!
trap 'kill $LLM $SRV 2>/dev/null' EXIT
for i in $(seq 1 40); do curl -sf localhost:8090/api/health >/dev/null && break; sleep 0.5; done
python "$HERE/seed.py" "$TMP/seed.json"
sleep 3
cd "$ROOT/web"   # Playwright aus web/node_modules
node "$HERE/store-shots.cjs" "$TMP/seed.json" "$TMP/raw"
node "$HERE/compose.cjs" "$TMP/raw" "$TMP/out"
node "$HERE/feature.cjs" "$TMP/out"
python - "$TMP/out" "$ROOT/store/images" <<'PY'
import glob, os, shutil, sys
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
for f in glob.glob(f"{src}/**/*.png", recursive=True):
    rel = os.path.relpath(f, src)[:-4] + ".jpg"
    os.makedirs(os.path.dirname(os.path.join(dst, rel)), exist_ok=True)
    Image.open(f).convert("RGB").save(os.path.join(dst, rel), quality=90, optimize=True)
print("store/images aktualisiert")
PY
