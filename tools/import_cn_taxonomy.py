#!/usr/bin/env python3
"""把 cn-math-taxonomy 仓库转换成 LernSelf 内容包。

用法：
    python tools/import_cn_taxonomy.py /path/to/cn-math-taxonomy content/packs/cn-taxonomy

源数据是 CC BY-NC 4.0。生成的内容包会在 pack.json 里标记 commercial=false，
服务端在 LERNSELF_COMMERCIAL=1 时拒绝加载。拿到作者的商用授权后，
把 --commercial-license 指向授权文件即可改为 commercial=true。

这个脚本只做字段映射，不复制源仓库的任何程序代码。
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

SUBJECT_BY_PREFIX = {"cnm": "math", "cne": "english", "cnc": "chinese", "cnp": "physics", "cnd": "morality",
                     "cns": "science", "cnh": "history", "cnb": "biology", "cng": "geography", "cnz": "politics",
                     "cnk": "chemistry"}
SUBJECT_NAMES = {"math": "数学", "english": "英语", "chinese": "语文", "physics": "物理", "morality": "道德与法治",
                 "science": "科学", "history": "历史", "biology": "生物", "geography": "地理", "politics": "思想政治",
                 "chemistry": "化学"}
LEVELS = {"basic": 1, "standard": 2, "advanced": 3}


def subject_of(topic: dict) -> str | None:
    """Fach aus dem Feld subject oder dem ID-Präfix. Unbekannt: None (wird übersprungen, nie still Mathe)."""
    if topic.get("subject") in SUBJECT_NAMES:
        return topic["subject"]
    return SUBJECT_BY_PREFIX.get(str(topic["id"]).split("_")[0])


def git_commit(repo: Path) -> str:
    try:
        return subprocess.check_output(["git", "-C", str(repo), "rev-parse", "HEAD"], text=True).strip()
    except Exception:
        return "unknown"


def convert(src: Path, out: Path, commercial_license: Path | None) -> dict:
    topics_raw = json.loads((src / "data/topics.json").read_text(encoding="utf-8"))
    deps_raw = json.loads((src / "data/dependencies.json").read_text(encoding="utf-8"))
    qs_raw = json.loads((src / "data/questions.json").read_text(encoding="utf-8"))

    topics = []
    known = set()
    skipped: dict[str, int] = {}
    for order, t in enumerate(topics_raw):
        if t.get("external"):
            continue
        subj = subject_of(t)
        if subj is None:
            key = str(t.get("subject") or t["id"].split("_")[0])
            skipped[key] = skipped.get(key, 0) + 1
            continue
        known.add(t["id"])
        item = {
            "id": t["id"],
            "subject": subj,
            "name": t["name"],
            "grade": t.get("grade"),
            "term": t.get("semester") or "",
            "unit": t.get("chapter") or "",
            "domain": t.get("domain") or "",
            "kind": t.get("type") or "",
            "summary": t.get("description") or "",
            "goals": list(t.get("mastery_criteria") or []),
            "order": order,
        }
        dq = t.get("diagnostic_question") or {}
        if dq.get("question"):
            item["diagnostic"] = {"question": dq["question"], "answer": str(dq.get("answer", ""))}
        if t.get("standards"):
            item["standards"] = [s["id"] for s in t["standards"] if s.get("id")]
        if t.get("mathLinks"):
            item["links"] = [{"id": x["id"], "reason": x.get("reason", "")} for x in t["mathLinks"] if x.get("id")]
        if t.get("lesson"):
            item["lesson"] = t["lesson"]
        topics.append(item)

    edges = []
    seen = set()
    for d in deps_raw:
        a, b = d.get("prerequisiteId"), d.get("topicId")
        if a not in known or b not in known or (a, b) in seen or a == b:
            continue
        seen.add((a, b))
        edges.append({"from": a, "to": b, "strength": "soft" if d.get("strength") == "soft" else "hard"})

    questions = []
    for q in qs_raw:
        if q.get("topicId") not in known:
            continue
        item = {
            "id": q["id"],
            "topic": q["topicId"],
            "level": LEVELS.get(q.get("difficulty"), 2),
            "type": q.get("type", "short"),
            "prompt": q.get("prompt", ""),
            "answer": str(q.get("answer", "")),
            "explanation": q.get("explanation", ""),
        }
        if q.get("choices"):
            item["choices"] = [{"key": c["key"], "text": c["text"], **({"figure": c["figure"]} if c.get("figure") else {})}
                               for c in q["choices"]]
        if q.get("hideChoiceText"):
            item["hideChoiceText"] = True
        for key in ("accept",):
            if q.get(key):
                item[key] = list(q[key])
        if q.get("unordered"):
            item["unordered"] = True
        if q.get("percent"):
            item["percent"] = True
        if q.get("figure"):
            item["figure"] = q["figure"]
        questions.append(item)

    subjects = sorted({t["subject"] for t in topics}, key=list(SUBJECT_NAMES).index)
    commercial = commercial_license is not None
    pack = {
        "id": "cn-taxonomy",
        "name": "中小学知识图谱（人教版对齐）",
        "version": git_commit(src)[:12],
        "subjects": [{"id": s, "name": SUBJECT_NAMES[s]} for s in subjects],
        "license": {
            "spdx": "CC-BY-NC-4.0",
            "url": "https://creativecommons.org/licenses/by-nc/4.0/",
            "commercial": commercial,
            "commercial_grant": commercial_license.name if commercial_license else None,
            "attribution": "知识图谱与题库来自 xiaoyang111222/cn-math-taxonomy（CC BY-NC 4.0），"
                           "已转换为 LernSelf 内容包格式。AI 生成初稿，未经教师审核。",
            "source": "https://github.com/xiaoyang111222/cn-math-taxonomy",
            "source_commit": git_commit(src),
        },
        "review_status": "ai-draft",
        "counts": {"topics": len(topics), "edges": len(edges), "questions": len(questions)},
        "skipped": skipped,
    }

    out.mkdir(parents=True, exist_ok=True)
    for name, data in (("pack.json", pack), ("topics.json", topics), ("edges.json", edges), ("questions.json", questions)):
        (out / name).write_text(json.dumps(data, ensure_ascii=False, indent=None if name != "pack.json" else 2),
                                encoding="utf-8")
    if commercial_license:
        (out / "COMMERCIAL-GRANT").write_text(commercial_license.read_text(encoding="utf-8"), encoding="utf-8")
    return pack


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("source", type=Path, help="cn-math-taxonomy 仓库目录")
    ap.add_argument("out", type=Path, help="输出的内容包目录")
    ap.add_argument("--commercial-license", type=Path, default=None,
                    help="作者书面商用授权文件；提供后内容包标记为可商用")
    args = ap.parse_args()
    if not (args.source / "data/topics.json").exists():
        print("找不到 data/topics.json，请确认源目录", file=sys.stderr)
        return 2
    pack = convert(args.source, args.out, args.commercial_license)
    print(json.dumps(pack["counts"], ensure_ascii=False), "->", args.out)
    print("commercial =", pack["license"]["commercial"])
    if pack["skipped"]:
        print("übersprungen (unbekanntes Fach):", pack["skipped"], file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
