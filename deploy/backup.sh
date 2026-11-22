#!/bin/sh
# Tägliche Sicherung der Datenbank, 30 Tage aufbewahrt (so steht es auf der Seite /delete-account).
# Auf dem Server einrichten:  crontab -e  →  30 3 * * * /pfad/zu/lernself/deploy/backup.sh
# Die Kopien liegen in deploy/data/lernself/backups. Zusätzlich regelmäßig auf einen anderen Rechner kopieren.
set -e
cd "$(dirname "$0")"
docker compose exec -T lernself python - <<'PY'
import pathlib, sqlite3, time
src = sqlite3.connect("/data/lernself.sqlite3")
folder = pathlib.Path("/data/backups")
folder.mkdir(exist_ok=True)
dst = sqlite3.connect(folder / time.strftime("lernself-%Y%m%d.sqlite3"))
src.backup(dst)
dst.close()
src.close()
for f in folder.glob("lernself-*.sqlite3"):
    if f.stat().st_mtime < time.time() - 30 * 86400:
        f.unlink()
print("backup ok")
PY
