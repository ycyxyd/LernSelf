"""Der Lehrplan-Graph als MCP-Dienst für DeepTutor (oder jeden anderen MCP-Client).

Nur lesend, nur allgemeine Lerninhalte. KI-Lernpfade einzelner Kinder und Kinderdaten sind nicht enthalten.
In DeepTutors settings/mcp.json eintragen:

    {"servers": {"lernself": {
        "type": "streamableHttp",
        "url": "http://lernself:8090/mcp",
        "headers": {"X-LernSelf-Key": "<LERNSELF_CURRICULUM_KEY>"},
        "allow_private_network": true
    }}}
"""
from __future__ import annotations

import hmac
import json
from typing import Any, Optional

from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings

from .content import ContentStore
from .i18n import grade_label

INSTRUCTIONS = (
    "LernSelf curriculum graph: school topics, prerequisite relations and practice questions. "
    "Before answering a student, use search_topics to find the topic, get_topic for its key points, goals and "
    "prerequisites, get_prerequisite_chain to find what the student should review first, and "
    "get_practice_questions for exercises. Questions include reference answers for the tutor only; "
    "do not give the answer to the student directly."
)


def _brief(store: ContentStore, tid: str) -> dict[str, Any]:
    t = store.topics[tid]
    return {"id": t.id, "name": t.name, "subject": t.subject, "grade": grade_label(t.grade), "unit": t.unit}


def _public(store: ContentStore, tid: str) -> bool:
    t = store.topics.get(tid)
    return bool(t) and not t.owner


def build_mcp(store: ContentStore) -> FastMCP:
    mcp = FastMCP(
        "lernself-curriculum",
        instructions=INSTRUCTIONS,
        stateless_http=True,
        json_response=True,
        streamable_http_path="/mcp",
        # Im Container-Netz ist der Hostname nicht localhost; DNS-Rebinding-Schutz übernehmen Proxy und Schlüssel
        transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
    )

    @mcp.tool(description="Search topics by keyword. Optional subject id, e.g. math, german, english, physics.")
    def search_topics(query: str, subject: Optional[str] = None, limit: int = 8) -> list[dict[str, Any]]:
        limit = max(1, min(int(limit), 20))
        return [{**_brief(store, t.id), "summary": t.summary} for t in store.search(query, subject, limit)]

    @mcp.tool(description="Details of one topic: key points, goals, prerequisites, follow-up topics and number of questions.")
    def get_topic(topic_id: str) -> dict[str, Any]:
        if not _public(store, topic_id):
            return {"error": f"unknown topic: {topic_id}"}
        d = store.topic_detail(topic_id)
        lic = store.packs[d["pack"]].license
        d["source"] = {"license": lic.get("spdx"), "attribution": lic.get("attribution")}
        return d

    @mcp.tool(description="Prerequisite chain of a topic in learning order (depth = how many levels back, 1 to 6).")
    def get_prerequisite_chain(topic_id: str, depth: int = 3) -> list[dict[str, Any]]:
        if not _public(store, topic_id):
            return [{"error": f"unknown topic: {topic_id}"}]
        depth = max(1, min(int(depth), 6))
        ids = store.ancestors_within([topic_id], depth) | {topic_id}
        hard = {p for p, s in store.prereqs.get(topic_id, []) if s == "hard"}
        return [{**_brief(store, t), "directHardPrerequisite": t in hard, "isTarget": t == topic_id}
                for t in store.topo_sort(ids)]

    @mcp.tool(description="Units and topics of a subject in one grade (grade is the school year number).")
    def list_units(subject: str, grade: int) -> list[dict[str, Any]]:
        return [{"unit": u["unit"], "term": u["term"],
                 "topics": [{"id": t, "name": store.topics[t].name} for t in u["topics"]]}
                for u in store.volumes(subject, int(grade))]

    @mcp.tool(description="Practice questions of a topic with reference answers and explanations. level: 1 basic, 2 standard, 3 advanced; empty for any.")
    def get_practice_questions(topic_id: str, count: int = 3, level: Optional[int] = None) -> list[dict[str, Any]]:
        pool = store.by_topic.get(topic_id, []) if _public(store, topic_id) else []
        if level:
            pool = [q for q in pool if q.level == int(level)] or pool
        count = max(1, min(int(count), 10))
        out = []
        for q in pool[:count]:
            item = {**q.for_learner(), **q.reveal()}
            item.pop("figure", None)  # SVG hilft dem Modell nicht, spart Tokens
            out.append(item)
        return out

    return mcp


class KeyGuard:
    """Einfacher gemeinsamer Schlüssel für den MCP-Endpunkt (X-LernSelf-Key oder Bearer)."""

    def __init__(self, app, key: str) -> None:
        self.app = app
        self.key = key

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and self.key:
            headers = {k.decode().lower(): v.decode() for k, v in scope.get("headers", [])}
            got = headers.get("x-lernself-key", "")
            auth = headers.get("authorization", "")
            if not got and auth.lower().startswith("bearer "):
                got = auth[7:].strip()
            if not hmac.compare_digest(got, self.key):
                body = json.dumps({"error": "X-LernSelf-Key required"}).encode()
                await send({"type": "http.response.start", "status": 401,
                            "headers": [(b"content-type", b"application/json")]})
                await send({"type": "http.response.body", "body": body})
                return
        await self.app(scope, receive, send)
