"""把 ECDICT（MIT 许可）里的中考、高考词汇转换成 LernSelf 的词库包。

用法：
    python tools/import_ecdict.py --csv ECDICT/ecdict.csv --commit <ECDICT 的提交号>

只做选词和清洗：
- 选词：tag 含 zk（中考）或 gk（高考）的词条；「小学核心词」取中考词表里当代语料词频最高的 600 个。
- 释义：去掉 [计] [医] 这类专业领域的义项，每个词性最多 3 个义项、最多 2 个词性。
- 音标：ECDICT 用的是旧式符号（ә ' : . ei ou），统一成现在国内教材用的国际音标（ə ˈ ː ˌ eɪ əʊ）。
- 词形：从 exchange 字段取复数、过去式等。
"""
from __future__ import annotations

import argparse
import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PRIMARY_SIZE = 600

POS_MAP = {"a.": "adj.", "ad.": "adv.", "interj.": "int."}
FORM_NAMES = {"s": "复数", "p": "过去式", "d": "过去分词", "i": "现在分词", "3": "第三人称单数",
              "r": "比较级", "t": "最高级"}
POS_RE = re.compile(r"^((?:[a-z]{1,6}\.)(?:\s*&\s*[a-z]{1,6}\.)?)\s*")
DOMAIN_RE = re.compile(r"\[[^\]]{1,6}\]\s*")
SPLIT_RE = re.compile(r"\s*[,，;；]\s*")


def clean_phonetic(ph: str) -> str:
    ph = (ph or "").strip().replace("\\", "")
    if not ph:
        return ""
    # 'ә'bju:s.ә'bju:z' 这种是名词、动词两种读音用 . 隔开：只取第一种
    if ph.count("'") >= 2 and "." in ph:
        second = ph.index("'", ph.index("'") + 1)
        cut = ph.rfind(".", 0, second)
        if cut > 0:
            ph = ph[:cut]
    table = {"ә": "ə", "є": "ɛ", "^": "ʌ", ":": "ː", "'": "ˈ", ".": "ˌ", ",": "ˌ", "ɡ": "g"}
    ph = "".join(table.get(c, c) for c in ph).strip(" ")
    # 旧式音标 → 新式：先换双元音，再换单个的短元音
    for old, new in (("əː", "ɜː"), ("ɛə", "eə"), ("ɒː", "ɔː"), ("ɒi", "ɔɪ"), ("ei", "eɪ"), ("ai", "aɪ"), ("ɔi", "ɔɪ"), ("au", "aʊ"),
                     ("əu", "əʊ"), ("ou", "əʊ"), ("iə", "ɪə"), ("uə", "ʊə")):
        ph = ph.replace(old, new)
    ph = re.sub(r"i(?!ː)", "ɪ", ph)
    ph = re.sub(r"u(?!ː)", "ʊ", ph)
    ph = re.sub(r"ɔ(?![ːɪ])", "ɒ", ph)
    return ph.rstrip("ˌ ")


def clean_translation(tr: str) -> list[list[str]]:
    lines = re.split(r"(?:\\r)?\\n|\r?\n", tr or "")
    senses: list[list[str]] = []
    for line in lines:
        line = line.strip()
        if not line or line.startswith("["):
            continue                                   # 专业领域义项（[计] [医] …）整行不要
        m = POS_RE.match(line)
        pos = ""
        if m:
            pos = m.group(1).replace(" ", "")
            pos = "&".join(POS_MAP.get(p, p) for p in pos.split("&"))
            line = line[m.end():]
        if line.startswith("["):
            continue                                   # 词性后面紧跟领域标签，也是专业义项
        line = DOMAIN_RE.sub("", line)
        parts: list[str] = []
        for p in SPLIT_RE.split(line):
            p = p.strip(" .")
            if p and p not in parts:
                parts.append(p)
        if not parts:
            continue
        senses.append([pos, "；".join(parts[:3])])
        if len(senses) >= 2:
            break
    return senses


def parse_forms(ex: str) -> dict[str, str]:
    forms: dict[str, str] = {}
    for item in (ex or "").split("/"):
        if ":" not in item:
            continue
        k, v = item.split(":", 1)
        if k in FORM_NAMES and v and v not in forms.values():
            forms[FORM_NAMES[k]] = v
    return forms


def rank(row: dict[str, str]) -> int:
    for key in ("frq", "bnc"):
        try:
            v = int(row.get(key) or 0)
        except ValueError:
            v = 0
        if v > 0:
            return v
    return 10 ** 7


def convert(csv_path: Path, commit: str) -> tuple[dict, list[dict]]:
    words: dict[str, dict] = {}
    with open(csv_path, encoding="utf-8", newline="") as fh:
        for row in csv.DictReader(fh):
            tags = set((row.get("tag") or "").split())
            if not tags & {"zk", "gk"}:
                continue
            word = (row["word"] or "").strip()
            if not re.fullmatch(r"[A-Za-z][A-Za-z' .-]{0,30}", word):
                continue
            senses = clean_translation(row.get("translation", ""))
            if not senses:
                continue
            key = word.lower()
            entry = {
                "id": key, "w": word, "ph": clean_phonetic(row.get("phonetic", "")), "s": senses,
                "f": parse_forms(row.get("exchange", "")), "b": sorted(t for t in tags if t in ("zk", "gk")),
                "r": rank(row),
            }
            old = words.get(key)
            # 大小写不同的重复词条（May / may）：留词频高的
            if old is None or entry["r"] < old["r"]:
                words[key] = entry
    ordered = sorted(words.values(), key=lambda e: (e["r"], e["id"]))
    zk = [e for e in ordered if "zk" in e["b"]]
    for e in zk[:PRIMARY_SIZE]:
        e["b"] = ["primary"] + e["b"]
    books = [
        {"id": "primary", "name": "小学核心词", "level": "小学",
         "description": f"中考词表里最常用的 {PRIMARY_SIZE} 个词，按词频排序",
         "count": min(PRIMARY_SIZE, len(zk))},
        {"id": "zk", "name": "中考词汇", "level": "初中", "description": "初中毕业要求的词汇，按词频排序",
         "count": len(zk)},
        {"id": "gk", "name": "高考词汇", "level": "高中", "description": "高中毕业要求的词汇，按词频排序",
         "count": sum(1 for e in ordered if "gk" in e["b"])},
    ]
    pack = {
        "id": "ecdict-school",
        "name": "中小学英语词汇",
        "version": f"ecdict-{commit[:8]}" if commit else "ecdict",
        "license": {
            "spdx": "MIT",
            "url": "https://github.com/skywind3000/ECDICT/blob/master/LICENSE",
            "commercial": True,
            "attribution": "单词、音标和中文释义来自 ECDICT（Copyright (c) 2025 Linwei，MIT 许可）。"
                           "LernSelf 按中考、高考标签和词频选词，删去了专业领域的义项，统一了音标符号。",
            "source": "https://github.com/skywind3000/ECDICT",
            "commit": commit or None,
        },
        "review_status": "machine-cleaned",
        "books": books,
    }
    return pack, ordered


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", type=Path, required=True)
    ap.add_argument("--commit", default="")
    ap.add_argument("--out", type=Path, default=ROOT / "content" / "vocab" / "ecdict-school")
    args = ap.parse_args()
    pack, words = convert(args.csv, args.commit)
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "pack.json").write_text(json.dumps(pack, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (args.out / "words.json").write_text(json.dumps(words, ensure_ascii=False, separators=(",", ":")) + "\n",
                                         encoding="utf-8")
    print(f"{len(words)} 个词 → {args.out}")
    for b in pack["books"]:
        print(f"  {b['name']}: {b['count']}")


if __name__ == "__main__":
    main()
