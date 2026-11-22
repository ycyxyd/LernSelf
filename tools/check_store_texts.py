"""Längen der Store-Texte prüfen (App Store Connect und Google Play)."""
import json
import sys
from pathlib import Path

LIMITS = {"name": 30, "subtitle": 30, "promotionalText": 170, "keywords": 100,
          "shortDescription": 80, "description": 4000, "whatsNew": 500}
data = json.loads((Path(__file__).resolve().parent.parent / "store" / "listing.json").read_text(encoding="utf-8"))
bad = 0
for lang, fields in data.items():
    if lang.startswith("_") or lang == "urls":
        continue
    for key, limit in LIMITS.items():
        n = len(fields.get(key, ""))
        flag = "OK " if 0 < n <= limit else "BAD"
        bad += flag == "BAD"
        print(f"{flag} {lang:8} {key:17} {n:5} / {limit}")
    if any(ch in fields.get("description", "") for ch in "–—"):
        print(f"BAD {lang} description contains a dash character"); bad += 1
sys.exit(1 if bad else 0)
