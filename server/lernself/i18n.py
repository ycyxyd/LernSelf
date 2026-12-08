"""Mehrsprachigkeit (Deutsch, Englisch, Chinesisch).

Die Sprache einer Anfrage kommt aus dem Header X-Lang (die App schickt die gerade angezeigte Sprache)
oder aus Accept-Language. Sie liegt in einer ContextVar, damit Fehlermeldungen, Notenbezeichnungen
und mehrsprachige Inhalte überall ohne extra Parameter in der richtigen Sprache erscheinen.

Mehrsprachige Inhaltsfelder sind entweder ein String oder ein Objekt {"de": ..., "en": ..., "zh": ...}.
"""
from __future__ import annotations

import os
from contextvars import ContextVar
from typing import Any, Iterable, Optional

ALL_LANGS = ("de", "en", "zh")
LANG_NAMES = {"de": "Deutsch", "en": "English", "zh": "中文"}
# Für Prompts an das Sprachmodell
LANG_ENGLISH_NAMES = {"de": "German", "en": "English", "zh": "Simplified Chinese"}

_current: ContextVar[str] = ContextVar("lernself_lang", default="")


def enabled_langs() -> list[str]:
    raw = os.environ.get("LERNSELF_LANGS", "de,en,zh")
    out = [x.strip() for x in raw.split(",") if x.strip() in ALL_LANGS]
    return out or ["de"]


def default_lang() -> str:
    return enabled_langs()[0]


def school_system() -> str:
    """de: deutsches Schulsystem (Klasse 1 bis 13); cn: chinesisches (一年级 … 高中)."""
    return os.environ.get("LERNSELF_SCHOOL", "de").strip().lower() or "de"


def normalize(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    v = value.strip().lower().replace("_", "-")
    if v.startswith("zh"):
        return "zh"
    if v.startswith("de"):
        return "de"
    if v.startswith("en"):
        return "en"
    return None


def pick(x_lang: Optional[str], accept_language: Optional[str]) -> str:
    allowed = enabled_langs()
    n = normalize(x_lang)
    if n in allowed:
        return n
    for part in (accept_language or "").split(","):
        n = normalize(part.split(";")[0])
        if n in allowed:
            return n
    return allowed[0]


def lang() -> str:
    return _current.get() or default_lang()


def set_lang(value: str):
    return _current.set(value)


def reset_lang(token) -> None:
    _current.reset(token)


class use_lang:
    """with use_lang("en"): ... (für Hintergrundaufgaben und Tests)"""

    def __init__(self, value: str) -> None:
        self.value = value
        self.token = None

    def __enter__(self):
        self.token = _current.set(self.value)
        return self

    def __exit__(self, *exc):
        _current.reset(self.token)


def loc(value: Any, lang_: Optional[str] = None, fallback: Iterable[str] = ()) -> Any:
    """Mehrsprachiges Feld auflösen. Reihenfolge: gewünschte Sprache, fallback, de, en, zh, erstes vorhandenes."""
    if not isinstance(value, dict):
        return value
    want = lang_ or lang()
    for k in (want, *fallback, "de", "en", "zh"):
        if k in value and value[k] not in (None, ""):
            return value[k]
    for v in value.values():
        return v
    return ""


# ---------------------------------------------------------------------- Kataloge

SUBJECTS: dict[str, dict[str, str]] = {
    "math": {"de": "Mathematik", "en": "Maths", "zh": "数学"},
    "german": {"de": "Deutsch", "en": "German", "zh": "德语"},
    "english": {"de": "Englisch", "en": "English", "zh": "英语"},
    "sachunterricht": {"de": "Sachunterricht", "en": "General studies", "zh": "常识"},
    "biology": {"de": "Biologie", "en": "Biology", "zh": "生物"},
    "physics": {"de": "Physik", "en": "Physics", "zh": "物理"},
    "chemistry": {"de": "Chemie", "en": "Chemistry", "zh": "化学"},
    "history": {"de": "Geschichte", "en": "History", "zh": "历史"},
    "geography": {"de": "Erdkunde", "en": "Geography", "zh": "地理"},
    "french": {"de": "Französisch", "en": "French", "zh": "法语"},
    "latin": {"de": "Latein", "en": "Latin", "zh": "拉丁语"},
    "computer": {"de": "Informatik", "en": "Computer science", "zh": "信息技术"},
    "politics": {"de": "Politik", "en": "Politics", "zh": "政治"},
    "chinese": {"de": "Chinesisch", "en": "Chinese", "zh": "语文"},
    "morality": {"de": "Moral und Recht", "en": "Morality and law", "zh": "道德与法治"},
    "science": {"de": "Naturwissenschaften", "en": "Science", "zh": "科学"},
    "other": {"de": "Sonstiges", "en": "Other", "zh": "其他"},
}
# Fächer, für die man KI-Lernpfade anlegen kann (deutsches Schulsystem)
PATH_SUBJECTS = ["math", "german", "english", "sachunterricht", "biology", "physics", "chemistry",
                 "history", "geography", "french", "latin", "computer", "politics", "other"]
SUBJECT_ORDER = ["math", "german", "english", "chinese", "sachunterricht", "science", "physics", "chemistry",
                 "biology", "history", "geography", "morality", "french", "latin", "computer", "politics", "other"]

STATES: dict[str, dict[str, str]] = {
    "BW": {"de": "Baden-Württemberg", "en": "Baden-Württemberg", "zh": "巴登-符腾堡"},
    "BY": {"de": "Bayern", "en": "Bavaria", "zh": "巴伐利亚"},
    "BE": {"de": "Berlin", "en": "Berlin", "zh": "柏林"},
    "BB": {"de": "Brandenburg", "en": "Brandenburg", "zh": "勃兰登堡"},
    "HB": {"de": "Bremen", "en": "Bremen", "zh": "不来梅"},
    "HH": {"de": "Hamburg", "en": "Hamburg", "zh": "汉堡"},
    "HE": {"de": "Hessen", "en": "Hesse", "zh": "黑森"},
    "MV": {"de": "Mecklenburg-Vorpommern", "en": "Mecklenburg-Western Pomerania", "zh": "梅克伦堡-前波美拉尼亚"},
    "NI": {"de": "Niedersachsen", "en": "Lower Saxony", "zh": "下萨克森"},
    "NW": {"de": "Nordrhein-Westfalen", "en": "North Rhine-Westphalia", "zh": "北莱茵-威斯特法伦"},
    "RP": {"de": "Rheinland-Pfalz", "en": "Rhineland-Palatinate", "zh": "莱茵兰-普法尔茨"},
    "SL": {"de": "Saarland", "en": "Saarland", "zh": "萨尔"},
    "SN": {"de": "Sachsen", "en": "Saxony", "zh": "萨克森"},
    "ST": {"de": "Sachsen-Anhalt", "en": "Saxony-Anhalt", "zh": "萨克森-安哈尔特"},
    "SH": {"de": "Schleswig-Holstein", "en": "Schleswig-Holstein", "zh": "石勒苏益格-荷尔斯泰因"},
    "TH": {"de": "Thüringen", "en": "Thuringia", "zh": "图林根"},
}

SCHOOL_TYPES: dict[str, dict[str, str]] = {
    "grundschule": {"de": "Grundschule", "en": "Primary school", "zh": "小学"},
    "gymnasium": {"de": "Gymnasium", "en": "Gymnasium", "zh": "文理中学（Gymnasium）"},
    "realschule": {"de": "Realschule", "en": "Realschule", "zh": "实科中学（Realschule）"},
    "gesamtschule": {"de": "Gesamtschule", "en": "Comprehensive school", "zh": "综合中学（Gesamtschule）"},
    "sekundarschule": {"de": "Sekundar- oder Oberschule", "en": "Secondary school", "zh": "中学（Sekundar-/Oberschule）"},
    "hauptschule": {"de": "Hauptschule", "en": "Hauptschule", "zh": "普通中学（Hauptschule）"},
    "foerderschule": {"de": "Förderschule", "en": "Special needs school", "zh": "特殊教育学校"},
    "other": {"de": "Andere Schulform", "en": "Other school type", "zh": "其他"},
}

_CN_GRADES = {
    1: "一年级", 2: "二年级", 3: "三年级", 4: "四年级", 5: "五年级", 6: "六年级",
    7: "七年级", 8: "八年级", 9: "九年级", 10: "高一", 11: "高二", 12: "选必一",
    13: "选必二", 14: "选必三", 15: "选必四", 16: "高中拓展",
}


def grade_range() -> list[int]:
    return list(range(1, 17)) if school_system() == "cn" else list(range(1, 14))


def grade_label(g: int, lang_: Optional[str] = None) -> str:
    g = int(g or 0)
    if g <= 0:
        return ""
    lg = lang_ or lang()
    if school_system() == "cn" and lg == "zh":
        return _CN_GRADES.get(g, f"{g} 年级")
    if lg == "zh":
        return f"{g} 年级"
    if lg == "en":
        return f"Grade {g}"
    return f"Klasse {g}"


def subject_name(sid: str, fallback: Any = None) -> str:
    if sid in SUBJECTS:
        return SUBJECTS[sid][lang()] if lang() in SUBJECTS[sid] else loc(SUBJECTS[sid])
    return str(loc(fallback) or sid)


def catalog(table: dict[str, dict[str, str]]) -> list[dict[str, str]]:
    return [{"id": k, "name": loc(v)} for k, v in table.items()]


# ---------------------------------------------------------------------- Texte

MESSAGES: dict[str, dict[str, Any]] = {
    "auth.login_required": {"de": "Bitte zuerst anmelden.", "en": "Please sign in first.", "zh": "请先登录"},
    "auth.expired": {"de": "Die Anmeldung ist abgelaufen. Bitte neu anmelden.",
                     "en": "Your session has expired. Please sign in again.", "zh": "登录已过期，请重新登录"},
    "auth.pin_required": {"de": "Dafür ist die Eltern-PIN nötig.", "en": "This needs the parent PIN.",
                          "zh": "需要家长 PIN"},
    "auth.consent_required": {"de": "Bitte der Datenschutzerklärung zustimmen.",
                              "en": "Please agree to the privacy notice.", "zh": "需要家长同意隐私说明"},
    "auth.token_invalid": {"de": "Der Link ist ungültig oder abgelaufen.", "en": "This link is invalid or has expired.",
                           "zh": "链接无效或已过期。"},
    "auth.google_off": {"de": "Anmeldung mit Google ist nicht eingerichtet.", "en": "Google sign-in is not set up.",
                        "zh": "尚未配置 Google 登录。"},
    "auth.google_failed": {"de": "Die Anmeldung mit Google hat nicht geklappt.", "en": "Google sign-in did not work.",
                           "zh": "Google 登录失败。"},
    "auth.google_unverified": {"de": "Die E-Mail-Adresse bei Google ist nicht bestätigt.", "en": "The email address at Google is not verified.",
                               "zh": "Google 邮箱尚未验证。"},
    "auth.bad_email": {"de": "Die E-Mail-Adresse ist ungültig.", "en": "This email address is not valid.",
                       "zh": "邮箱格式不对"},
    "auth.email_taken": {"de": "Diese E-Mail-Adresse ist schon registriert.",
                         "en": "This email address is already registered.", "zh": "这个邮箱已经注册过"},
    "auth.bad_login": {"de": "E-Mail-Adresse oder Passwort ist falsch.", "en": "Wrong email or password.",
                       "zh": "邮箱或密码不对"},
    "auth.old_pin_first": {"de": "Zum Ändern zuerst die aktuelle PIN eingeben.",
                           "en": "Enter the current PIN before changing it.", "zh": "修改 PIN 需要先输入旧 PIN"},
    "auth.pin_locked": {"de": "Zu viele falsche PIN-Eingaben. Bitte in 15 Minuten erneut versuchen.",
                        "en": "Too many wrong PIN attempts. Please try again in 15 minutes.",
                        "zh": "PIN 错误次数太多，请 15 分钟后再试"},
    "auth.bad_pin": {"de": "Die PIN ist falsch.", "en": "Wrong PIN.", "zh": "PIN 不对"},
    "auth.bad_password": {"de": "Das Passwort ist falsch.", "en": "Wrong password.", "zh": "密码不对"},
    "membership.bad_code": {"de": "Der Code ist ungültig oder abgelaufen.", "en": "This code is invalid or expired.", "zh": "优惠码无效或已过期"},
    "membership.code_used": {"de": "Dieser Code wurde bereits verwendet.", "en": "This code has already been used.", "zh": "这个优惠码已经用完了"},
    "membership.payment_unconfigured": {"de": "Zahlungen sind auf diesem Server noch nicht eingerichtet.",
                                        "en": "Payments are not configured on this server yet.", "zh": "当前服务器还没有配置支付"},
    "membership.payment_unavailable": {"de": "Die Zahlungsseite ist gerade nicht erreichbar.",
                                        "en": "The payment page is currently unavailable.", "zh": "支付页面暂时无法打开"},
    "rate.limited": {"de": "Zu viele Anfragen. Bitte kurz warten.", "en": "Too many requests. Please wait a moment.",
                     "zh": "操作太频繁，请稍后再试"},
    "child.max": {"de": "Höchstens 6 Kinder pro Familie.", "en": "At most 6 children per family.",
                  "zh": "最多 6 个孩子"},
    "style.invalid": {"de": "Diesen Stil gibt es für diese Klassenstufe nicht.", "en": "This style is not available for this school year.", "zh": "这个年级段没有这种风格"},
    "child.not_found": {"de": "Dieses Kind wurde nicht gefunden.", "en": "Child not found.", "zh": "找不到这个孩子"},
    "child.bad_value": {"de": "Ungültige Angabe: {field}.", "en": "Invalid value: {field}.", "zh": "填写的内容不对：{field}"},
    "vocab.no_book": {"de": "Diese Wortliste gibt es nicht.", "en": "This word list does not exist.",
                      "zh": "没有这个词库"},
    "api.closed": {"de": "Nicht verfügbar.", "en": "Not available.", "zh": "未开放"},
    "api.key_required": {"de": "X-LernSelf-Key fehlt.", "en": "X-LernSelf-Key is required.", "zh": "需要 X-LernSelf-Key"},
    "topic.not_found": {"de": "Dieses Thema wurde nicht gefunden.", "en": "Topic not found.", "zh": "找不到这个知识点"},
    "time.up": {"de": "Die Lernzeit für heute ist aufgebraucht. Morgen geht es weiter.",
                "en": "Today's learning time is used up. See you tomorrow.", "zh": "今天的学习时间已用完，明天再继续"},
    "diag.empty_scope": {"de": "In diesem Bereich gibt es keine Themen.", "en": "There are no topics in this range.",
                         "zh": "这个范围没有知识点"},
    "diag.not_found": {"de": "Dieser Test wurde nicht gefunden.", "en": "Assessment not found.",
                       "zh": "找不到这次诊断"},
    "diag.whole_grade": {"de": "{grade} komplett", "en": "All of {grade}", "zh": "{grade}全册"},
    "question.none": {"de": "Zu diesem Thema gibt es noch keine Aufgaben.",
                      "en": "There are no exercises for this topic yet.", "zh": "这个知识点还没有题目"},
    "question.not_found": {"de": "Diese Aufgabe wurde nicht gefunden.", "en": "Question not found.",
                           "zh": "找不到这道题"},
    "question.answer_first": {"de": "Diese Aufgabe bitte zuerst beantworten.", "en": "Please answer this question first.",
                              "zh": "这道题要先作答"},
    "tutor.busy": {"de": "Der KI-Tutor ist gerade beschäftigt. Bitte gleich noch einmal fragen.",
                   "en": "The AI tutor is busy. Please ask again in a moment.", "zh": "AI 助教正忙，请稍后再问"},
    "tutor.daily_limit": {"de": "Die Fragen an den KI-Tutor sind für heute aufgebraucht. Morgen geht es weiter.",
                          "en": "You have used all AI tutor questions for today. See you tomorrow.",
                          "zh": "今天的 AI 助教次数已用完，明天再来"},
    "tutor.fallback_notice": {"de": "(Der KI-Tutor ist gerade nicht erreichbar. Hier die Erklärung aus dem Lernstoff.)\n",
                              "en": "(The AI tutor can't be reached right now. Here is the explanation from the lesson.)\n",
                              "zh": "（AI 助教暂时连不上，先用课本内容讲给你听）\n"},
    "vocab.none": {"de": "Es ist noch keine Wortliste verfügbar.", "en": "No word list is available yet.",
                   "zh": "还没有可用的词库"},
    "vocab.too_fast": {"de": "Etwas langsamer, bitte.", "en": "Please slow down a little.", "zh": "操作太快了，请稍后再试"},
    "vocab.no_word": {"de": "Dieses Wort gibt es nicht.", "en": "Word not found.", "zh": "没有这个单词"},
    "vocab.bad_list": {"de": "list muss wrong, learned oder mastered sein.",
                       "en": "list must be wrong, learned or mastered.", "zh": "list 只能是 wrong、learned 或 mastered"},
    "practice.suggest": {"de": "Wiederhole zuerst „{name}“, danach fällt es leichter.",
                         "en": "Review “{name}” first, then this will be easier.",
                         "zh": "先回去复习一下「{name}」，再回来会更容易。"},
    "praise": {"de": ["Richtig", "Stimmt genau", "Gut gemacht"], "en": ["Correct", "That's right", "Well done"],
               "zh": ["回答正确", "正确", "答对了"]},
    "comfort": {"de": ["Leider nicht richtig", "Nicht ganz. Schau dir die Erklärung an."],
                "en": ["Not correct", "Not quite. Have a look at the explanation."],
                "zh": ["回答不正确", "这题没答对，先看解析"]},
    "plan.review": {"de": "Zeit zum Wiederholen", "en": "Time to review", "zh": "到复习时间了，巩固一下"},
    "plan.fix": {"de": "Im Einstufungstest noch unsicher", "en": "Still shaky in the assessment",
                 "zh": "摸底发现这里还不牢"},
    "plan.new": {"de": "Bereit für etwas Neues", "en": "Ready for something new", "zh": "准备好了，可以学新内容"},
    "plan.path": {"de": "Nächster Schritt im Lernpfad „{name}“", "en": "Next step in the learning path “{name}”",
                  "zh": "学习路径「{name}」的下一步"},
    "paths.disabled": {"de": "Auf diesem Server ist keine KI für Lernpfade eingerichtet.",
                       "en": "No AI is set up on this server for learning paths.",
                       "zh": "这台服务器没有接 AI，不能生成学习路径"},
    "paths.ai_off": {"de": "Die KI ist in der Familie ausgeschaltet. Eltern können sie im Elternbereich einschalten.",
                     "en": "AI is switched off for this family. Parents can turn it on in the parent area.",
                     "zh": "家长关闭了 AI。可以在家长中心打开。"},
    "paths.child_not_allowed": {"de": "Neue Lernpfade legen deine Eltern im Elternbereich an.",
                                "en": "Your parents create new learning paths in the parent area.",
                                "zh": "新的学习路径由家长在家长中心创建"},
    "paths.daily_limit": {"de": "Heute wurden schon genug Lernpfade erstellt. Morgen geht es weiter.",
                          "en": "Enough learning paths have been created today. Try again tomorrow.",
                          "zh": "今天已经生成了足够多的学习路径，明天再来"},
    "paths.max": {"de": "Es gibt schon {n} Lernpfade. Bitte zuerst einen alten löschen.",
                  "en": "There are already {n} learning paths. Please delete an old one first.",
                  "zh": "已经有 {n} 条学习路径，请先删除旧的"},
    "paths.not_found": {"de": "Dieser Lernpfad wurde nicht gefunden.", "en": "Learning path not found.",
                        "zh": "找不到这条学习路径"},
    "paths.not_ready": {"de": "Dieser Lernpfad ist noch nicht fertig.", "en": "This learning path is not ready yet.",
                        "zh": "这条学习路径还没生成好"},
    "paths.not_school": {"de": "Dazu kann ich keinen Lernpfad erstellen. Bitte ein Schulthema eingeben.",
                         "en": "I can't make a learning path for that. Please enter a school topic.",
                         "zh": "这个内容不能生成学习路径，请输入一个学校里学的主题"},
    "paths.failed": {"de": "Der Lernpfad konnte nicht erstellt werden. Bitte noch einmal versuchen.",
                     "en": "The learning path could not be created. Please try again.",
                     "zh": "学习路径没有生成成功，请再试一次"},
    "paths.interrupted": {"de": "Die Erstellung wurde unterbrochen. Bitte noch einmal versuchen.",
                          "en": "Creation was interrupted. Please try again.", "zh": "生成被中断了，请再试一次"},
    "paths.too_few": {"de": "Die KI hat zu wenige brauchbare Aufgaben geliefert. Bitte noch einmal versuchen.",
                      "en": "The AI returned too few usable exercises. Please try again.",
                      "zh": "AI 生成的可用题目太少，请再试一次"},
    "paths.goal_short": {"de": "Bitte das Thema etwas genauer beschreiben.", "en": "Please describe the topic a bit more.",
                         "zh": "请把主题写得具体一点"},
    "paths.basics_unit": {"de": "Grundlagen", "en": "Foundations", "zh": "基础"},
    "safety.too_long": {"de": "Die Frage ist zu lang. Bitte in kleinere Fragen aufteilen.",
                        "en": "That question is too long. Please split it into smaller questions.",
                        "zh": "问题太长了，请分成几个小问题分别提问。"},
    "safety.pii": {"de": "Hinweis: {what} ist eine persönliche Angabe. Erzähl sie niemandem im Internet, auch nicht dem KI-Tutor. Die Nachricht wurde nicht gesendet.",
                   "en": "Note: {what} is personal information. Don't share it with anyone online, including the AI tutor. The message was not sent.",
                   "zh": "提醒：{what}属于个人信息，不要告诉网上的任何人，包括 AI 助教。这条消息没有发送。"},
    "safety.distress": {"de": "Danke, dass du mir das erzählst. Das ist wichtig. Sag es bitte sofort deinen Eltern, einer Lehrkraft oder einem Erwachsenen, dem du vertraust. Wenn du dich gerade nicht sicher fühlst, hol dir Hilfe bei einem Erwachsenen in deiner Nähe. Du kannst auch kostenlos anrufen: {helpline}. Im Notfall: 112. Du bist nicht allein.",
                        "en": "Thank you for telling me. This is important. Please tell your parents, a teacher or another adult you trust right away. If you don't feel safe right now, get help from an adult near you. You can also call for free: {helpline}. In an emergency: 112. You are not alone.",
                        "zh": "谢谢你愿意告诉我，这件事很重要。请马上告诉爸爸妈妈、老师，或者你信任的大人。如果你现在觉得不安全，请找身边的大人帮忙，也可以免费打电话：{helpline}。紧急情况请打 112。你不是一个人，大人会帮你的。"},
    "safety.link_hidden": {"de": "(Link ausgeblendet)", "en": "(link hidden)", "zh": "（链接已隐藏）"},
    "pii.phone": {"de": "Eine Telefonnummer", "en": "A phone number", "zh": "电话号码"},
    "pii.mobile": {"de": "Eine Handynummer", "en": "A mobile number", "zh": "手机号"},
    "pii.id": {"de": "Eine Ausweisnummer", "en": "An ID number", "zh": "身份证号"},
    "pii.bank": {"de": "Eine Kontonummer", "en": "A bank account number", "zh": "银行账号"},
    "pii.email": {"de": "Eine E-Mail-Adresse", "en": "An email address", "zh": "邮箱"},
    "pii.social": {"de": "Ein Konto in sozialen Netzwerken", "en": "A social media account", "zh": "社交账号"},
    "pii.address": {"de": "Deine Adresse", "en": "Your address", "zh": "住址"},
    "pii.password": {"de": "Ein Passwort", "en": "A password", "zh": "密码"},
    "consent.version": {"de": "", "en": "", "zh": ""},
}


def tr(key: str, lang_: Optional[str] = None, **kw: Any) -> Any:
    entry = MESSAGES.get(key)
    if entry is None:
        return key
    value = loc(entry, lang_)
    if isinstance(value, str) and kw:
        try:
            return value.format(**kw)
        except (KeyError, IndexError):
            return value
    return value


DEFAULT_HELPLINE = {
    "de": "Nummer gegen Kummer 116 111",
    "en": "Nummer gegen Kummer 116 111 (in German)",
    "zh": "Nummer gegen Kummer 116 111（德语儿童热线）",
}


def helpline() -> str:
    custom = os.environ.get("TUTOR_HELPLINE", "").strip()
    return custom or DEFAULT_HELPLINE.get(lang(), DEFAULT_HELPLINE["de"])
