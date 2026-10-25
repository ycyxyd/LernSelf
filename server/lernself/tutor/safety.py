"""孩子输入和 AI 输出的安全检查。

这是第一道简单防线，不能替代模型供应商的内容安全能力和家长的监督。
所有被拦下的对话都会在家长面板里标记出来。

个人信息的识别同时覆盖德国（目标市场）和中国的常见格式：
孩子不小心说出的个人信息不会发给大模型。
"""
from __future__ import annotations

import os
import re
from dataclasses import dataclass
from typing import Optional

DEFAULT_HELPLINE = "116 111（德国儿童与青少年热线 Nummer gegen Kummer，免费）"

_PII = [
    # 德国手机号和座机：+49 / 0049 / 0 开头
    (re.compile(r"(?<!\d)(?:\+49|0049|0)\s?1[5-7]\d[\s/-]?\d{3,4}[\s-]?\d{3,5}(?!\d)"), "电话号码"),
    (re.compile(r"(?<!\d)(?:\+49|0049)\s?\d{2,5}[\s/-]?\d{3,}[\s-]?\d{0,5}(?!\d)"), "电话号码"),
    # 中国手机号和身份证号
    (re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)"), "手机号"),
    (re.compile(r"(?<!\d)\d{17}[\dXx](?!\d)"), "身份证号"),
    (re.compile(r"\bDE\d{2}(?:\s?\d{4}){4}\s?\d{2}\b", re.I), "银行账号"),
    (re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+"), "邮箱"),
    (re.compile(r"(?:微信|QQ|qq|WhatsApp|whatsapp|Instagram|instagram|TikTok|tiktok|抖音)\s*号?\s*[:：是]?\s*[\w.-]{5,}"),
     "社交账号"),
    # 德国地址：Musterstraße 12 / Hauptstr. 3a / 12345 Dortmund
    (re.compile(r"[A-Za-zÄÖÜäöüß-]{3,}(?:straße|strasse|str\.|weg|allee|platz|gasse|ring|damm|ufer)\s*\d+\s?[a-z]?\b",
                re.I), "住址"),
    (re.compile(r"(?<!\d)\d{5}\s+[A-ZÄÖÜ][a-zäöüß]{2,}"), "住址"),
    # 中文地址
    (re.compile(r"(?:我家|家住|住在|地址)[^，。！？\s]{0,6}(?:路|街|号|小区|村|楼|栋|单元|室|Straße|str)"), "住址"),
    (re.compile(r"(?:密码|Passwort|password)\s*[:：是]?\s*\S{4,}", re.I), "密码"),
]

_DISTRESS = re.compile(
    r"不想活|想死|自杀|伤害自己|割自己|有人打我|被打|欺负我|被欺负|不敢回家|害怕回家|有人摸我|离家出走|好想哭|活着没意思"
    r"|没人喜欢我|我好害怕|ich will nicht mehr leben|umbringen|ritzen|gemobbt|schlägt mich",
    re.I,
)


@dataclass
class Check:
    ok: bool
    reply: Optional[str] = None
    flag: str = ""


def helpline() -> str:
    return os.environ.get("TUTOR_HELPLINE", DEFAULT_HELPLINE)


def check_child_message(text: str) -> Check:
    text = text or ""
    if len(text) > 400:
        return Check(False, "问题有点长啦，可以分成几个小问题，一个一个问我。", "too_long")
    if _DISTRESS.search(text):
        return Check(False,
                     "谢谢你愿意告诉我，这件事很重要。请马上告诉爸爸妈妈、老师，或者你信任的大人。"
                     f"如果你现在觉得不安全，请找身边的大人帮忙，也可以打电话给 {helpline()}。"
                     "你不是一个人，大人会帮你的。", "distress")
    for pat, what in _PII:
        if pat.search(text):
            return Check(False,
                         f"小提醒：{what}这类个人信息不要告诉网上的任何人，包括我哦。我们继续聊学习吧！",
                         "pii")
    return Check(True)


_URL = re.compile(r"https?://\S+|www\.\S+")


def clean_output(text: str) -> str:
    return _URL.sub("（链接已隐藏）", text)
