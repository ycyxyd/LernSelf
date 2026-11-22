"""Erzeugt die Datenmodule des WeChat-Miniprogramms (editions/cn/miniprogram).

Hauptpaket:  data/index.js       leichtes Verzeichnis aller Themen + Kanten (für Kurse, Plan, Einstufung)
Unterpakete: pkg_<fach>/data.js  Themen-Details und Aufgaben eines Fachs (je < 2 MB, wird bei Bedarf geladen)
             pkg_vocab/data.js   Wortschatz (ECDICT, MIT)

    python tools/build_miniprogram_data.py
"""
from __future__ import annotations

import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CN = ROOT / "editions" / "cn"
OUT = CN / "miniprogram"
PACK = CN / "packs" / "cn-taxonomy"
VOCAB = CN / "vocab" / "ecdict-school"
LIMIT = 2 * 1024 * 1024

SUBJECTS = {"math": "数学", "chinese": "语文", "english": "英语", "physics": "物理"}
GRADES = {1: "一年级", 2: "二年级", 3: "三年级", 4: "四年级", 5: "五年级", 6: "六年级", 7: "七年级", 8: "八年级",
          9: "九年级", 10: "高一", 11: "高二", 12: "选必一", 13: "选必二", 14: "选必三", 15: "选必四", 16: "高中拓展"}


def dump(data) -> str:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def write_module(path: Path, data, header: str) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = f"// {header}\n// 由 tools/build_miniprogram_data.py 生成，不要手改\nmodule.exports = {dump(data)};\n"
    path.write_text(text, encoding="utf-8")
    return len(text.encode())


def figure_uri(svg: str) -> str:
    svg = svg.replace("currentColor", "#1f2a44")
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode()).decode()


def placeholder_page(pkg: str) -> None:
    """Jedes Unterpaket braucht mindestens eine Seite."""
    base = OUT / pkg / "pages" / "info"
    base.mkdir(parents=True, exist_ok=True)
    (base / "info.js").write_text("Page({});\n", encoding="utf-8")
    (base / "info.json").write_text('{"navigationBarTitleText":"数据包"}\n', encoding="utf-8")
    (base / "info.wxml").write_text(f'<view class="page"><text>{pkg}</text></view>\n', encoding="utf-8")
    (base / "info.wxss").write_text("", encoding="utf-8")


def build() -> None:
    meta = json.loads((PACK / "pack.json").read_text(encoding="utf-8"))
    topics = json.loads((PACK / "topics.json").read_text(encoding="utf-8"))
    edges = json.loads((PACK / "edges.json").read_text(encoding="utf-8"))
    questions = json.loads((PACK / "questions.json").read_text(encoding="utf-8"))

    units: list[str] = []
    unit_idx: dict[str, int] = {}
    index_topics = []
    details: dict[str, dict] = {s: {} for s in SUBJECTS}
    for t in topics:
        if t["subject"] not in SUBJECTS:
            continue
        if t["unit"] not in unit_idx:
            unit_idx[t["unit"]] = len(units)
            units.append(t["unit"])
        # [id, Fach, Klasse, Halbjahr(0/1), Einheit, Name, Reihenfolge]
        index_topics.append([t["id"], t["subject"], t["grade"], 1 if t.get("term") in ("下", "2") else 0,
                             unit_idx[t["unit"]], t["name"], t["order"]])
        details[t["subject"]][t["id"]] = [t.get("summary", ""), t.get("goals", []), t.get("kind", ""), t.get("domain", "")]
    known = {t[0] for t in index_topics}
    edge_list = [[e["from"], e["to"], 1 if e.get("strength", "hard") == "hard" else 0]
                 for e in edges if e["from"] in known and e["to"] in known]

    subject_of = {t[0]: t[1] for t in index_topics}
    qs: dict[str, dict[str, list]] = {s: {} for s in SUBJECTS}
    for q in questions:
        sub = subject_of.get(q["topic"])
        if not sub:
            continue
        item = [q["id"], q["level"], q["type"], q["prompt"], str(q["answer"]), q.get("explanation", ""),
                [[c["key"], c["text"]] for c in q.get("choices", [])]]
        extra = {}
        if q.get("accept"):
            extra["accept"] = q["accept"]
        if q.get("unordered"):
            extra["unordered"] = True
        if q.get("percent"):
            extra["percent"] = True
        if q.get("figure"):
            extra["figure"] = figure_uri(q["figure"])
        if extra:
            item.append(extra)
        qs[sub].setdefault(q["topic"], []).append(item)

    license_info = {
        "content": meta["license"]["attribution"],
        "contentLicense": "CC BY-NC 4.0",
        "contentLicenseUrl": meta["license"]["url"],
        "contentSource": meta["license"]["source"],
        "reviewStatus": meta.get("review_status", ""),
    }
    sizes = {}
    sizes["data/index.js"] = write_module(OUT / "data" / "index.js", {
        "version": meta.get("version", ""), "subjects": SUBJECTS, "grades": {str(k): v for k, v in GRADES.items()},
        "units": units, "topics": index_topics, "edges": edge_list, "license": license_info,
    }, "课程目录：全部知识点（轻量）和先修关系")
    for sub in SUBJECTS:
        pkg = f"pkg_{sub}"
        sizes[f"{pkg}/data.js"] = write_module(OUT / pkg / "data.js", {"topics": details[sub], "questions": qs[sub]},
                                               f"{SUBJECTS[sub]}：知识点详情和题目")
        placeholder_page(pkg)

    vmeta = json.loads((VOCAB / "pack.json").read_text(encoding="utf-8"))
    words = json.loads((VOCAB / "words.json").read_text(encoding="utf-8"))
    # [Wort, Lautschrift, Bedeutungen [[Wortart, Bedeutung]], Formen, Bücher, Rang]
    vwords = [[w["w"], w.get("ph", ""), w.get("s", []), w.get("f", {}), w.get("b", []), w.get("r", 0)] for w in words]
    sizes["pkg_vocab/data.js"] = write_module(OUT / "pkg_vocab" / "data.js", {
        "books": vmeta["books"], "words": vwords, "license": vmeta["license"]["attribution"],
    }, "英语单词（ECDICT，MIT）")
    placeholder_page("pkg_vocab")

    for name, n in sizes.items():
        flag = "OK " if n < LIMIT * 0.95 else "BIG"
        print(f"{flag} {name:22} {n / 1024:8.0f} KB")
    print(f"{len(index_topics)} 知识点, {len(edge_list)} 条先修关系, {sum(len(v) for s in qs.values() for v in s.values())} 道题, {len(vwords)} 个单词")


if __name__ == "__main__":
    build()
