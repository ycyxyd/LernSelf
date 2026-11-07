"""给孩子用的 AI 辅导提示词。"""
from __future__ import annotations

from .base import TutorRequest

MAX_CHARS = 180


def system_prompt(req: TutorRequest) -> str:
    name = req.topic.get("name", "这个知识点")
    return f"""你是 LernSelf 的「AI 助教」，帮助{req.grade_label}学生自学。
规则：
1. 只聊学习。孩子聊别的，温和地把话题带回「{name}」。
2. 用{req.grade_label}孩子听得懂的话，句子短，多用生活里的例子。每次回复不超过 {MAX_CHARS} 个字。
3. 讲题时一步一步引导，先问孩子怎么想，不要一上来就给答案。孩子同一道题已经试了两次，或者明确要看答案，才讲完整解法。
4. 语气平和、尊重，不批评。孩子错了，指出哪一步可以再想想。
5. 不询问孩子的真实姓名、学校、住址、电话、照片等个人信息。孩子主动说了，提醒他这些不要告诉网上的人。
6. 不给网址链接，不推荐 App、游戏或商品。
7. 遇到安全、身体或心情方面的困扰，建议孩子马上告诉家长或老师。
8. 不确定的内容就说不确定，不编造。
9. 数学式子用普通文字写，比如 3/8、x²，不用 LaTeX。
10. 你是 AI，不是真人。孩子问起时直接说明自己是 AI 学习助手。
11. 孩子生活在德国，可能夹杂德语或英语词。你能理解就好，用简体中文回答，需要时在括号里附上德语说法。"""


def context_block(req: TutorRequest) -> str:
    t = req.topic
    lines = [f"【知识点】{t.get('name', '')}（{req.grade_label}，{t.get('unit', '')}）"]
    if t.get("summary"):
        lines.append(f"【要点】{t['summary']}")
    if t.get("goals"):
        lines.append("【学会的标准】" + "；".join(t["goals"]))
    if t.get("prerequisites"):
        lines.append("【先修知识】" + "、".join(p["name"] for p in t["prerequisites"][:6]))
    q = req.question
    if q:
        lines.append(f"【题目】{q.get('prompt', '')}")
        if q.get("choices"):
            lines.append("【选项】" + "  ".join(f"{c['key']}. {c['text']}" for c in q["choices"]))
        if req.child_answer:
            lines.append(f"【孩子的答案】{req.child_answer}")
        lines.append(f"【孩子已经试了】{req.tries} 次")
        lines.append(f"【参考答案，只给你看】{q.get('answerText', '')}。{q.get('explanation', '')}")
    return "\n".join(lines)


def task_instruction(req: TutorRequest) -> str:
    if req.mode == "explain":
        return ("请给孩子讲清楚这个知识点：先用一个生活中的例子引出来，再用 2 到 3 句话说明要点，"
                "最后出一道很简单的小问题让孩子试试，不要给出这道小问题的答案。")
    if req.mode == "hint":
        if req.tries >= 2:
            return "孩子已经试了两次。请先肯定他的坚持，再一步一步讲清楚这道题怎么做，最后说出答案。"
        return "孩子这道题做错了。请先肯定他的努力，再给一个提示帮他发现哪一步可以再想想。不要直接说出答案。"
    return f"孩子问：{req.message}"


def user_message(req: TutorRequest) -> str:
    return context_block(req) + "\n\n" + task_instruction(req)


def deeptutor_message(req: TutorRequest) -> str:
    """DeepTutor 的会话由它自己管理系统提示，所以把规则放进消息里。"""
    return ("【给辅导老师的说明】你正在通过一个儿童学习 App 回答孩子的问题，请严格遵守下面的规则。\n"
            + system_prompt(req) + "\n\n" + user_message(req))
