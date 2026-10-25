"""把课程图谱作为 MCP 服务提供给 DeepTutor（或任何 MCP 客户端）。

只读，只含课程内容，不含任何孩子的数据（数据最小化）。
DeepTutor 的 settings/mcp.json 里这样登记：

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

from .content import GRADE_LABELS, ContentStore

INSTRUCTIONS = (
    "LernSelf 课程图谱：中国中小学课程的知识点、先修关系和练习题。"
    "回答学生问题前，可以先用 search_topics 找到对应知识点，再用 get_topic 看要点、学会的标准和先修知识，"
    "用 get_prerequisite_chain 找出学生需要先补的内容，用 get_practice_questions 取练习题。"
    "题目带参考答案，只给辅导老师参考，不要直接告诉学生答案。"
)


def _brief(store: ContentStore, tid: str) -> dict[str, Any]:
    t = store.topics[tid]
    return {"id": t.id, "name": t.name, "subject": t.subject,
            "grade": GRADE_LABELS.get(t.grade, str(t.grade)), "unit": t.unit}


def build_mcp(store: ContentStore) -> FastMCP:
    mcp = FastMCP(
        "lernself-curriculum",
        instructions=INSTRUCTIONS,
        stateless_http=True,
        json_response=True,
        streamable_http_path="/mcp",
        # 在容器网络里主机名不是 localhost，DNS 重绑定保护交给反向代理和 API Key
        transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
    )

    @mcp.tool(description="按关键词搜索知识点。subject 可选：math、chinese、english、physics。")
    def search_topics(query: str, subject: Optional[str] = None, limit: int = 8) -> list[dict[str, Any]]:
        limit = max(1, min(int(limit), 20))
        return [{**_brief(store, t.id), "summary": t.summary} for t in store.search(query, subject, limit)]

    @mcp.tool(description="一个知识点的详情：要点、学会的标准、先修知识、后续知识和题量。")
    def get_topic(topic_id: str) -> dict[str, Any]:
        if topic_id not in store.topics:
            return {"error": f"没有这个知识点：{topic_id}"}
        d = store.topic_detail(topic_id)
        lic = store.packs[d["pack"]].license
        d["source"] = {"license": lic.get("spdx"), "attribution": lic.get("attribution")}
        return d

    @mcp.tool(description="学会某个知识点之前要掌握的先修链，按先学后学排好序（depth 是往前追几层，1 到 6）。")
    def get_prerequisite_chain(topic_id: str, depth: int = 3) -> list[dict[str, Any]]:
        if topic_id not in store.topics:
            return [{"error": f"没有这个知识点：{topic_id}"}]
        depth = max(1, min(int(depth), 6))
        ids = store.ancestors_within([topic_id], depth) | {topic_id}
        hard = {p for p, s in store.prereqs.get(topic_id, []) if s == "hard"}
        return [{**_brief(store, t), "directHardPrerequisite": t in hard, "isTarget": t == topic_id}
                for t in store.topo_sort(ids)]

    @mcp.tool(description="某学科某年级的单元和知识点目录。grade：1 到 9 是一至九年级，10 起是高中各册。")
    def list_units(subject: str, grade: int) -> list[dict[str, Any]]:
        return [{"unit": u["unit"], "term": u["term"],
                 "topics": [{"id": t, "name": store.topics[t].name} for t in u["topics"]]}
                for u in store.volumes(subject, int(grade))]

    @mcp.tool(description="取某个知识点的练习题，带参考答案和解析。level：1 基础，2 标准，3 提高；不填表示不限。")
    def get_practice_questions(topic_id: str, count: int = 3, level: Optional[int] = None) -> list[dict[str, Any]]:
        pool = store.by_topic.get(topic_id, [])
        if level:
            pool = [q for q in pool if q.level == int(level)] or pool
        count = max(1, min(int(count), 10))
        out = []
        for q in pool[:count]:
            item = {**q.for_learner(), **q.reveal()}
            item.pop("figure", None)  # 图形是 SVG，模型用不上，省 token
            out.append(item)
        return out

    return mcp


class KeyGuard:
    """给 MCP 端点加一个简单的共享密钥检查（X-LernSelf-Key 或 Bearer）。"""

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
                body = json.dumps({"error": "需要 X-LernSelf-Key"}).encode()
                await send({"type": "http.response.start", "status": 401,
                            "headers": [(b"content-type", b"application/json")]})
                await send({"type": "http.response.body", "body": body})
                return
        await self.app(scope, receive, send)
