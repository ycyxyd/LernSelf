"""不需要大模型的辅导：直接用知识点的要点、目标和题目解析组织回复。

用途：没有配置大模型时的默认模式、大模型出错时的兜底、自动化测试。
"""
from __future__ import annotations

import asyncio
from typing import AsyncIterator

from .base import TutorRequest


def _compose(req: TutorRequest) -> str:
    t = req.topic
    name = t.get("name", "这个知识点")
    if req.mode == "explain":
        parts = [f"我们来学「{name}」。"]
        if t.get("summary"):
            parts.append(t["summary"])
        if t.get("goals"):
            parts.append("学会以后，你能做到：" + "；".join(t["goals"]) + "。")
        pre = [p["name"] for p in t.get("prerequisites", [])[:2]]
        if pre:
            parts.append(f"它会用到以前学过的「{'」「'.join(pre)}」。")
        parts.append("准备好了就点「开始练习」，做几道题检验一下。")
        return "".join(parts)
    if req.mode == "hint":
        q = req.question or {}
        if req.tries >= 2 and q.get("explanation"):
            return f"我们一起看看这道题怎么做：{q['explanation']} 答案是 {q.get('answerText', '')}。"
        pre = [p["name"] for p in t.get("prerequisites", [])[:1]]
        tip = "再读一遍题目，圈出题目里的数和关键词。"
        if pre:
            tip += f"这道题要用到「{pre[0]}」，想一想那里学过的方法。"
        if t.get("goals"):
            tip += f"提示：{t['goals'][0]}。"
        return tip
    return (f"AI 助教现在是离线模式，只能讲课本上的内容。关于「{name}」，要点是："
            f"{t.get('summary', '')} 需要更详细的解答，可以请家长在家长中心打开 AI 辅导。")


class OfflineTutor:
    name = "offline"

    async def stream(self, req: TutorRequest) -> AsyncIterator[str]:
        text = _compose(req)
        for i in range(0, len(text), 6):
            yield text[i:i + 6]
            await asyncio.sleep(0)
