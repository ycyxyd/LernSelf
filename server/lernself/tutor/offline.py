"""Tutor ohne Sprachmodell: baut die Antwort aus Kernaussage, Lernzielen und Lösungsweg des Themas.

Wird genutzt, wenn keine KI eingerichtet ist, wenn die KI ausfällt, und in automatischen Tests.
"""
from __future__ import annotations

import asyncio
from typing import AsyncIterator

from .base import TutorRequest

_T = {
    "de": {
        "fallback": "dieses Thema", "intro": "Wir lernen „{name}“. ", "goals": "Danach kannst du: {goals}. ",
        "pre": "Dafür brauchst du, was du schon über {pre} gelernt hast. ", "q": "„", "qc": "“", "join": " und ",
        "go": "Wenn du bereit bist, tippe auf „Üben“ und probiere ein paar Aufgaben.",
        "solve": "Schauen wir uns die Aufgabe gemeinsam an: {exp} Die Lösung ist {ans}.",
        "tip": "Lies die Aufgabe noch einmal und markiere die Zahlen und Schlüsselwörter. ",
        "tip_pre": "Hier hilft dir, was du über „{pre}“ gelernt hast. ", "tip_goal": "Tipp: {goal}.",
        "chat": "Der KI-Tutor ist gerade im Offline-Modus und kann nur den Lernstoff wiedergeben. Zu „{name}“: {summary} Für ausführlichere Antworten können deine Eltern im Elternbereich die KI einschalten.",
        "sep": "; ",
    },
    "en": {
        "fallback": "this topic", "intro": "Let's learn “{name}”. ", "goals": "Afterwards you can: {goals}. ",
        "pre": "It builds on what you already learned about {pre}. ", "q": "“", "qc": "”", "join": " and ",
        "go": "When you're ready, tap “Practise” and try a few exercises.",
        "solve": "Let's look at this exercise together: {exp} The answer is {ans}.",
        "tip": "Read the exercise again and mark the numbers and key words. ",
        "tip_pre": "What you learned about “{pre}” will help here. ", "tip_goal": "Hint: {goal}.",
        "chat": "The AI tutor is in offline mode right now and can only repeat the lesson. About “{name}”: {summary} For more detailed answers, your parents can turn on AI in the parent area.",
        "sep": "; ",
    },
    "zh": {
        "fallback": "这个知识点", "intro": "我们来学「{name}」。", "goals": "学会以后，你能做到：{goals}。",
        "pre": "它会用到以前学过的{pre}。", "q": "「", "qc": "」", "join": "",
        "go": "准备好了就点「开始练习」，做几道题检验一下。",
        "solve": "我们一起看看这道题怎么做：{exp} 答案是 {ans}。",
        "tip": "再读一遍题目，圈出题目里的数和关键词。",
        "tip_pre": "这道题要用到「{pre}」，想一想那里学过的方法。", "tip_goal": "提示：{goal}。",
        "chat": "AI 助教现在是离线模式，只能讲课本上的内容。关于「{name}」，要点是：{summary} 需要更详细的解答，可以请家长在家长中心打开 AI 辅导。",
        "sep": "；",
    },
}


def _compose(req: TutorRequest) -> str:
    T = _T.get(req.lang, _T["de"])
    t = req.topic
    name = t.get("name") or T["fallback"]
    if req.mode == "explain":
        parts = [T["intro"].format(name=name)]
        if t.get("summary"):
            parts.append(t["summary"].rstrip() + " ")
        if t.get("goals"):
            parts.append(T["goals"].format(goals=T["sep"].join(g.rstrip(".。") for g in t["goals"])))
        pre = [p["name"] for p in t.get("prerequisites", [])[:2]]
        if pre:
            parts.append(T["pre"].format(pre=T["join"].join(f"{T['q']}{p}{T['qc']}" for p in pre)))
        parts.append(T["go"])
        return "".join(parts)
    if req.mode == "hint":
        q = req.question or {}
        if req.tries >= 2 and q.get("explanation"):
            return T["solve"].format(exp=q["explanation"], ans=q.get("answerText", ""))
        tip = T["tip"]
        pre = [p["name"] for p in t.get("prerequisites", [])[:1]]
        if pre:
            tip += T["tip_pre"].format(pre=pre[0])
        if t.get("goals"):
            tip += T["tip_goal"].format(goal=t["goals"][0].rstrip(".。"))
        return tip.strip()
    return T["chat"].format(name=name, summary=t.get("summary", ""))


class OfflineTutor:
    name = "offline"

    async def stream(self, req: TutorRequest) -> AsyncIterator[str]:
        text = _compose(req)
        step = 6 if req.lang == "zh" else 18
        for i in range(0, len(text), step):
            yield text[i:i + step]
            await asyncio.sleep(0)
