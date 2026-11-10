"""Erzeugt content/vocab/lernself-englisch: Englisch-Vokabeln für deutsche Schulen (Klasse 3 bis 10).

Quellen
- Wortauswahl, Einteilung in Klassenstufen und deutsche Bedeutungen: eigene Listen in tools/vocab_de/*.tsv
  (von LernSelf geschrieben, kommerziell nutzbar).
- Lautschrift und Wortformen: ECDICT (MIT-Lizenz), gleiche Bereinigung wie tools/import_ecdict.py.
  Die chinesischen Bedeutungen aus ECDICT werden nicht übernommen: bei Schulwörtern stehen dort oft
  seltene Bedeutungen vorne (mum: 菊花). Chinesische Bedeutungen kommen später als eigene Spalte dazu.

    python tools/build_vocab_de.py --csv ECDICT/ecdict.csv --commit <ECDICT-Commit>
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from import_ecdict import clean_phonetic, parse_forms, rank  # noqa: E402

LISTS = ROOT / "tools" / "vocab_de"
OUT = ROOT / "content" / "vocab" / "lernself-englisch"
FORM_CODES = {"复数": "pl", "过去式": "past", "过去分词": "pp", "现在分词": "ing", "第三人称单数": "3sg",
              "比较级": "comp", "最高级": "sup"}


def L(de, en, zh):
    return {"de": de, "en": en, "zh": zh}


BOOKS = [
    {"id": "gs", "file": "gs.tsv", "name": L("Englisch Grundschule", "English, primary school", "英语 小学"),
     "level": L("Klasse 3 und 4", "Grades 3 and 4", "3 至 4 年级"),
     "description": L("Grundwortschatz aus der Grundschule: Farben, Zahlen, Familie, Tiere, Essen, Schule",
                      "Basic primary school words: colours, numbers, family, animals, food, school",
                      "小学基础词汇：颜色、数字、家庭、动物、食物、学校"),
     "grades": [1, 4], "new_task": "choice", "spell_from": 3, "also": ["k56"], "order": "file"},
    {"id": "k56", "file": "k56.tsv", "name": L("Englisch Klasse 5 und 6", "English, grades 5 and 6", "英语 5 至 6 年级"),
     "level": L("Klasse 5 und 6", "Grades 5 and 6", "5 至 6 年级"),
     "description": L("Wortschatz der ersten beiden Jahre an der weiterführenden Schule, mit dem Grundschulwortschatz",
                      "Vocabulary of the first two years at secondary school, including the primary school words",
                      "中学前两年的词汇，包含小学词汇"),
     "grades": [5, 6], "new_task": "spell", "spell_from": 2, "order": "file"},
    {"id": "k78", "file": "k78.tsv", "name": L("Englisch Klasse 7 und 8", "English, grades 7 and 8", "英语 7 至 8 年级"),
     "level": L("Klasse 7 und 8", "Grades 7 and 8", "7 至 8 年级"),
     "description": L("Häufige Wörter für Klasse 7 und 8: Umwelt, Medien, Reisen, Gefühle",
                      "Common words for grades 7 and 8: environment, media, travel, feelings",
                      "7 至 8 年级常用词：环境、媒体、旅行、情感"),
     "grades": [7, 8], "new_task": "spell", "spell_from": 2, "order": "freq"},
    {"id": "k910", "file": "k910.tsv", "name": L("Englisch Klasse 9 und 10", "English, grades 9 and 10", "英语 9 至 10 年级"),
     "level": L("Klasse 9 und 10", "Grades 9 and 10", "9 至 10 年级"),
     "description": L("Wortschatz für Klasse 9 und 10 und den Übergang in die Oberstufe: Gesellschaft, Politik, Wissenschaft",
                      "Vocabulary for grades 9 and 10 and the move to upper school: society, politics, science",
                      "9 至 10 年级及高中衔接词汇：社会、政治、科学"),
     "grades": [9, 13], "new_task": "spell", "spell_from": 2, "order": "freq"},
]


def word_id(w: str) -> str:
    return re.sub(r"[^a-z0-9'-]+", "-", w.strip().lower()).strip("-")


def read_list(path: Path) -> list[tuple[str, str, str]]:
    out = []
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = [p.strip() for p in line.split("|")]
        if len(parts) != 3 or not all(parts):
            raise SystemExit(f"{path.name}:{n}: erwartet Wort|Wortart|Bedeutung, gefunden: {line}")
        out.append((parts[0], parts[1], parts[2]))
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", required=True, type=Path)
    ap.add_argument("--commit", default="")
    args = ap.parse_args()

    lists = {b["id"]: read_list(LISTS / b["file"]) for b in BOOKS}
    wanted = {w.lower() for items in lists.values() for w, _, _ in items}
    rows: dict[str, dict[str, str]] = {}
    with args.csv.open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            key = row["word"].strip().lower()
            if key in wanted and (key not in rows or row["word"].islower()):
                rows[key] = row

    words: dict[str, dict] = {}
    pos_index = 0
    for b in BOOKS:
        for w, pos, gloss in lists[b["id"]]:
            wid = word_id(w)
            gloss = re.sub(r"\s*;\s*", "; ", gloss)
            if wid in words:
                e = words[wid]
                if not any(p == pos for p, _ in e["s"]["de"]):
                    e["s"]["de"].append([pos, gloss])
                continue
            row = rows.get(w.lower())
            pos_index += 1
            r = pos_index if b["order"] == "file" else 100_000 + (rank(row) if row else 10 ** 6)
            e = {"id": wid, "w": w, "ph": clean_phonetic(row["phonetic"]) if row else "",
                 "s": {"de": [[pos, gloss]]}, "b": [b["id"], *b.get("also", [])], "r": r}
            if row and " " not in w:
                e["_forms"] = {FORM_CODES.get(k, k): v for k, v in parse_forms(row.get("exchange", "")).items()}
            words[wid] = e

    # Wortformen nur für die Wortarten, die in der Liste stehen
    allowed = {"n.": {"pl"}, "v.": {"past", "pp", "ing", "3sg"}, "adj.": {"comp", "sup"}}
    for e in words.values():
        forms = e.pop("_forms", {})
        ok = set().union(*(allowed.get(p, set()) for p, _ in e["s"]["de"]))
        forms = {k: v for k, v in forms.items() if k in ok}
        if forms:
            e["f"] = forms

    counts = {b["id"]: sum(1 for e in words.values() if b["id"] in e["b"]) for b in BOOKS}
    missing_ph = [e["w"] for e in words.values() if not e["ph"] and " " not in e["w"]]
    pack = {
        "id": "lernself-englisch",
        "name": L("Englisch-Vokabeln für deutsche Schulen", "English vocabulary for German schools", "德国学校英语词汇"),
        "version": "1.0.0",
        "gloss_lang": "de",
        "voice": "en-GB",
        "license": {
            "spdx": "LicenseRef-LernSelf-Original AND MIT",
            "url": "https://github.com/skywind3000/ECDICT/blob/master/LICENSE",
            "commercial": True,
            "attribution": L(
                "Wortauswahl und deutsche Bedeutungen: LernSelf. Lautschrift und Wortformen: ECDICT von Linwei (MIT-Lizenz).",
                "Word selection and German meanings: LernSelf. Phonetics and word forms: ECDICT by Linwei (MIT licence).",
                "选词和德语释义：LernSelf。音标和词形：ECDICT（作者 Linwei，MIT 许可）。"),
            "source": "https://github.com/skywind3000/ECDICT",
            "commit": args.commit or None,
        },
        "review_status": "ai-draft",
        "books": [{k: b[k] for k in ("id", "name", "level", "description", "grades", "new_task", "spell_from")}
                  | {"count": counts[b["id"]]} for b in BOOKS],
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "pack.json").write_text(json.dumps(pack, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    (OUT / "words.json").write_text(json.dumps(list(words.values()), ensure_ascii=False, separators=(",", ":")) + "\n",
                                    encoding="utf-8")
    lic = args.csv.parent / "LICENSE"
    if lic.exists():
        shutil.copy(lic, OUT / "LICENSE-ECDICT")
    print(f"{len(words)} Wörter; Bücher {counts}; ohne Lautschrift: {missing_ph[:30]} ({len(missing_ph)})")


if __name__ == "__main__":
    main()
