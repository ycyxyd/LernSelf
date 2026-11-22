"""Zusätzliche Übungsaufgaben für content/packs/lernself-mathe, regelbasiert und reproduzierbar.

Jede Aufgabe gibt es auf Deutsch, Englisch und Chinesisch. Zahlen werden je Sprache geschrieben
(Deutsch: 6 420 und 2,5 · Englisch: 6,420 und 2.5 · Chinesisch: 6420 und 2.5).
Antworten stehen in der kanonischen Form, die der Server beim Bewerten erwartet
(Dezimalpunkt, Brüche als a/b, mehrere Zahlen durch Komma getrennt).

Wird von tools/build_starter_math.py benutzt. Aufgaben-Nummern beginnen bei 101.
"""
from __future__ import annotations

import random
from decimal import Decimal
from fractions import Fraction
from math import gcd

LANGS = ("de", "en", "zh")
MUL = {"de": "·", "en": "×", "zh": "×"}
DIV = {"de": ":", "en": "÷", "zh": "÷"}

NAMES = [("Lena", "Lena", "莉娜"), ("Tim", "Tim", "蒂姆"), ("Mia", "Mia", "米娅"), ("Ben", "Ben", "本"),
         ("Emma", "Emma", "艾玛"), ("Paul", "Paul", "保罗"), ("Noah", "Noah", "诺亚"), ("Sofia", "Sofia", "索菲亚")]


def L(de, en, zh):
    return {"de": de, "en": en, "zh": zh}


def fi(n: int, lang: str) -> str:
    """Ganze Zahl im Aufgabentext."""
    if abs(n) < 1000 or lang == "zh":
        return str(n)
    s = f"{n:,}"
    return s.replace(",", " ") if lang == "de" else s


def fd(x, lang: str) -> str:
    """Dezimalzahl im Aufgabentext (x als Decimal oder str)."""
    s = format(Decimal(str(x)).normalize(), "f")
    return s.replace(".", ",") if lang == "de" else s


def f2(x, lang: str) -> str:
    """Betrag mit zwei Nachkommastellen."""
    s = format(Decimal(str(x)).quantize(Decimal("0.01")), "f")
    return s.replace(".", ",") if lang == "de" else s


def euro(x, lang: str) -> str:
    s = format(Decimal(str(x)).quantize(Decimal("0.01")), "f")
    return {"de": s.replace(".", ",") + " €", "en": "€" + s, "zh": s + " 欧元"}[lang]


def canon_dec(x) -> str:
    return format(Decimal(str(x)).normalize(), "f")


def canon_frac(f: Fraction) -> str:
    return str(f.numerator) if f.denominator == 1 else f"{f.numerator}/{f.denominator}"


def T(fn) -> dict:
    """Text in allen Sprachen aus einer Funktion lang -> str."""
    return {lang: fn(lang) for lang in LANGS}


def num(level, prompt, answer, expl, qtype="numeric"):
    return {"level": level, "type": qtype, "prompt": prompt, "answer": str(answer), "explanation": expl}


def choice(level, prompt, options, correct_index, expl):
    return {"level": level, "type": "choice", "prompt": prompt,
            "choices": [{"key": "ABCD"[i], "text": o} for i, o in enumerate(options)],
            "answer": "ABCD"[correct_index], "explanation": expl}


def name(rng):
    return rng.choice(NAMES)


def pick(rng, pool, k):
    pool = list(pool)
    rng.shuffle(pool)
    return pool[:k]


# --------------------------------------------------------------------------- Klasse 1
def g_m01(rng):
    out = []
    for x in pick(rng, range(3, 19), 2):
        out.append(num(1, T(lambda l: {"de": f"Welche Zahl kommt nach {x}?", "en": f"Which number comes after {x}?",
                                       "zh": f"{x} 后面的一个数是几？"}[l]), x + 1,
                       L(f"Nach {x} kommt {x + 1}.", f"{x + 1} comes after {x}.", f"{x} 后面是 {x + 1}。")))
    for x in pick(rng, range(3, 21), 2):
        out.append(num(1, L(f"Welche Zahl kommt vor {x}?", f"Which number comes before {x}?", f"{x} 前面的一个数是几？"), x - 1,
                       L(f"Vor {x} kommt {x - 1}.", f"{x - 1} comes before {x}.", f"{x} 前面是 {x - 1}。")))
    for b in pick(rng, range(1, 10), 2):
        out.append(num(2, L(f"1 Zehner und {b} Einer. Welche Zahl ist das?", f"1 ten and {b} ones. Which number is that?",
                            f"1 个十和 {b} 个一合起来是几？"), 10 + b,
                       L(f"1 Zehner ist 10, dazu {b} Einer: {10 + b}.", f"1 ten is 10, plus {b} ones makes {10 + b}.",
                         f"1 个十是 10，再加 {b} 个一是 {10 + b}。")))
    for x in pick(rng, range(2, 18), 2):
        out.append(num(2, L(f"Welche Zahl liegt genau zwischen {x} und {x + 2}?", f"Which number is exactly between {x} and {x + 2}?",
                            f"哪个数正好在 {x} 和 {x + 2} 中间？"), x + 1,
                       L(f"{x}, {x + 1}, {x + 2}: in der Mitte steht {x + 1}.", f"{x}, {x + 1}, {x + 2}: {x + 1} is in the middle.",
                         f"{x}、{x + 1}、{x + 2}，中间的是 {x + 1}。")))
    for _ in range(2):
        nums = pick(rng, range(1, 21), 3)
        small = rng.random() < 0.5
        target = min(nums) if small else max(nums)
        out.append(choice(1, L("Welche Zahl ist am kleinsten?" if small else "Welche Zahl ist am größten?",
                               "Which number is the smallest?" if small else "Which number is the largest?",
                               "下面哪个数最小？" if small else "下面哪个数最大？"),
                          [str(n) for n in nums], nums.index(target),
                          L(f"{target} ist {'kleiner' if small else 'größer'} als die anderen Zahlen.",
                            f"{target} is {'smaller' if small else 'larger'} than the other numbers.",
                            f"{target} 比另外两个数都{'小' if small else '大'}。")))
    return out


def _plus_word(rng, a, b, s, level):
    n = name(rng)
    if a >= 100:
        if rng.random() < 0.5:
            p = L(f"Im Zoo waren am Vormittag {a} Besucher und am Nachmittag {b}. Wie viele Besucher waren es an diesem Tag?",
                  f"The zoo had {a} visitors in the morning and {b} in the afternoon. How many visitors were there that day?",
                  f"动物园上午来了 {a} 位游客，下午来了 {b} 位。这一天一共来了多少位游客？")
        else:
            p = L(f"{n[0]} sammelt im Spiel erst {a} Punkte und dann noch {b}. Wie viele Punkte sind es zusammen?",
                  f"In a game {n[1]} first scores {a} points and then {b} more. How many points is that altogether?",
                  f"{n[2]}在游戏里先得了 {a} 分，又得了 {b} 分。一共得了多少分？")
        return num(level, p, s, L(f"Zusammen heißt plus: {a} + {b} = {s}.", f"Altogether means adding: {a} + {b} = {s}.",
                                  f"求一共有多少用加法：{a} + {b} = {s}。"))
    kind = rng.choice(["marbles", "stickers", "birds"])
    if kind == "marbles":
        p = L(f"{n[0]} hat {a} Murmeln und bekommt {b} dazu. Wie viele Murmeln sind es jetzt?",
              f"{n[1]} has {a} marbles and gets {b} more. How many marbles are there now?",
              f"{n[2]}有 {a} 颗弹珠，又得到 {b} 颗。现在一共有几颗？")
    elif kind == "stickers":
        p = L(f"{n[0]} klebt {a} Sticker ins Heft und dann noch {b}. Wie viele Sticker sind im Heft?",
              f"{n[1]} puts {a} stickers in a book and then {b} more. How many stickers are in the book?",
              f"{n[2]}先在本子上贴了 {a} 张贴纸，又贴了 {b} 张。本子上一共有几张？")
    else:
        p = L(f"Auf dem Dach sitzen {a} Vögel. {b} Vögel kommen dazu. Wie viele sind es jetzt?",
              f"There are {a} birds on the roof. {b} more birds arrive. How many are there now?",
              f"房顶上有 {a} 只鸟，又飞来 {b} 只。现在一共有几只？")
    return num(level, p, s, L(f"Zusammen heißt plus: {a} + {b} = {s}.", f"Altogether means adding: {a} + {b} = {s}.",
                              f"求一共有多少用加法：{a} + {b} = {s}。"))


def _minus_word(rng, a, b, d, level):
    n = name(rng)
    if a >= 30:
        if rng.random() < 0.5:
            p = L(f"Ein Buch hat {a} Seiten. {n[0]} hat schon {b} Seiten gelesen. Wie viele Seiten fehlen noch?",
                  f"A book has {a} pages. {n[1]} has already read {b} pages. How many pages are left?",
                  f"一本书有 {a} 页，{n[2]}已经读了 {b} 页。还剩多少页没读？")
        else:
            p = L(f"In einem Kino gibt es {a} Plätze. {b} Plätze sind besetzt. Wie viele Plätze sind noch frei?",
                  f"A cinema has {a} seats. {b} seats are taken. How many seats are still free?",
                  f"电影院有 {a} 个座位，已经坐了 {b} 人。还有多少个空座位？")
        return num(level, p, d, L(f"Übrig heißt minus: {a} - {b} = {d}.", f"Left over means subtracting: {a} - {b} = {d}.",
                                  f"求还剩多少用减法：{a} - {b} = {d}。"))
    kind = rng.choice(["apples", "balloons", "cookies"])
    if kind == "apples":
        p = L(f"{n[0]} hat {a} Äpfel und verschenkt {b}. Wie viele Äpfel bleiben übrig?",
              f"{n[1]} has {a} apples and gives {b} away. How many apples are left?",
              f"{n[2]}有 {a} 个苹果，送给别人 {b} 个。还剩几个？")
    elif kind == "balloons":
        p = L(f"Es sind {a} Luftballons. {b} platzen. Wie viele Luftballons sind noch da?",
              f"There are {a} balloons. {b} of them pop. How many balloons are still there?",
              f"有 {a} 个气球，破了 {b} 个。还剩几个？")
    else:
        p = L(f"Auf dem Teller liegen {a} Kekse. {n[0]} isst {b} davon. Wie viele liegen noch auf dem Teller?",
              f"There are {a} biscuits on the plate. {n[1]} eats {b} of them. How many are still on the plate?",
              f"盘子里有 {a} 块饼干，{n[2]}吃了 {b} 块。盘子里还剩几块？")
    return num(level, p, d, L(f"Übrig heißt minus: {a} - {b} = {d}.", f"Left over means subtracting: {a} - {b} = {d}.",
                              f"求还剩多少用减法：{a} - {b} = {d}。"))


def g_m02(rng):
    pairs = [(a, b) for a in range(1, 10) for b in range(1, 10) if a + b <= 10]
    out = []
    for a, b in pick(rng, pairs, 5):
        out.append(num(1, L(f"{a} + {b} = ?", f"{a} + {b} = ?", f"{a} + {b} = ?"), a + b,
                       L(f"{a} und {b} zusammen sind {a + b}.", f"{a} and {b} together make {a + b}.", f"{a} 和 {b} 合起来是 {a + b}。")))
    for a, b in pick(rng, pairs, 2):
        s = a + b
        out.append(num(2, L(f"{a} + □ = {s}. Welche Zahl gehört in das Kästchen?", f"{a} + □ = {s}. Which number goes in the box?",
                            f"{a} + □ = {s}，□ 里应该填几？"), b,
                       L(f"Von {a} bis {s} fehlen {b}: {a} + {b} = {s}.", f"From {a} to {s} you need {b} more: {a} + {b} = {s}.",
                         f"从 {a} 到 {s} 还差 {b}：{a} + {b} = {s}。")))
    for a, b in pick(rng, pairs, 2):
        out.append(_plus_word(rng, a, b, a + b, 2))
    return out


def g_m03(rng):
    pairs = [(a, b) for a in range(2, 11) for b in range(1, a)]
    out = []
    for a, b in pick(rng, pairs, 5):
        out.append(num(1, L(f"{a} - {b} = ?", f"{a} - {b} = ?", f"{a} - {b} = ?"), a - b,
                       L(f"Von {a} nimmst du {b} weg, es bleiben {a - b}.", f"Take {b} away from {a} and {a - b} are left.",
                         f"{a} 去掉 {b} 还剩 {a - b}。")))
    for a, b in pick(rng, pairs, 2):
        d = a - b
        out.append(num(2, L(f"{a} - □ = {d}. Welche Zahl gehört in das Kästchen?", f"{a} - □ = {d}. Which number goes in the box?",
                            f"{a} - □ = {d}，□ 里应该填几？"), b,
                       L(f"Weil {d} + {b} = {a} ist, gilt {a} - {b} = {d}.", f"Because {d} + {b} = {a}, it follows that {a} - {b} = {d}.",
                         f"因为 {d} + {b} = {a}，所以 {a} - {b} = {d}。")))
    for a, b in pick(rng, pairs, 2):
        out.append(_minus_word(rng, a, b, a - b, 2))
    return out


def g_m04(rng):
    pairs = [(a, b) for a in range(2, 10) for b in range(2, 10) if a + b > 10]
    out = []
    for i, (a, b) in enumerate(pick(rng, pairs, 8)):
        s, first = a + b, 10 - a
        rest = b - first
        expl = L(f"Zerlege {b} in {first} und {rest}: {a} + {first} = 10, 10 + {rest} = {s}.",
                 f"Split {b} into {first} and {rest}: {a} + {first} = 10, 10 + {rest} = {s}.",
                 f"把 {b} 分成 {first} 和 {rest}：{a} + {first} = 10，10 + {rest} = {s}。")
        if i < 6:
            out.append(num(1 if i < 3 else 2, L(f"{a} + {b} = ?", f"{a} + {b} = ?", f"{a} + {b} = ?"), s, expl))
        else:
            q = _plus_word(rng, a, b, s, 2)
            q["explanation"] = expl
            out.append(q)
    return out


def g_m05(rng):
    pairs = [(a, b) for a in range(11, 19) for b in range(2, 10) if (a - 10) < b and a - b >= 1]
    out = []
    for i, (a, b) in enumerate(pick(rng, pairs, 8)):
        d, first = a - b, a - 10
        rest = b - first
        expl = L(f"Zerlege {b} in {first} und {rest}: {a} - {first} = 10, 10 - {rest} = {d}.",
                 f"Split {b} into {first} and {rest}: {a} - {first} = 10, 10 - {rest} = {d}.",
                 f"把 {b} 分成 {first} 和 {rest}：{a} - {first} = 10，10 - {rest} = {d}。")
        if i < 6:
            out.append(num(1 if i < 3 else 2, L(f"{a} - {b} = ?", f"{a} - {b} = ?", f"{a} - {b} = ?"), d, expl))
        else:
            q = _minus_word(rng, a, b, d, 2)
            q["explanation"] = expl
            out.append(q)
    return out


# --------------------------------------------------------------------------- Klasse 2
def g_m06(rng):
    out = []
    for x in pick(rng, range(21, 100), 2):
        t, o = divmod(x, 10)
        out.append(num(1, L(f"Wie viele Zehner hat die Zahl {x}?", f"How many tens does {x} have?", f"{x} 里面有几个十？"), t,
                       L(f"{x} besteht aus {t} Zehnern und {o} Einern.", f"{x} is {t} tens and {o} ones.", f"{x} 由 {t} 个十和 {o} 个一组成。")))
    for t, o in pick(rng, [(t, o) for t in range(2, 10) for o in range(1, 10)], 2):
        out.append(num(1, L(f"{t} Zehner und {o} Einer. Welche Zahl ist das?", f"{t} tens and {o} ones. Which number is that?",
                            f"{t} 个十和 {o} 个一合起来是几？"), 10 * t + o,
                       L(f"{t} Zehner sind {10 * t}, dazu {o} Einer: {10 * t + o}.", f"{t} tens are {10 * t}, plus {o} ones makes {10 * t + o}.",
                         f"{t} 个十是 {10 * t}，再加 {o} 个一是 {10 * t + o}。")))
    for x in pick(rng, [19, 29, 39, 49, 59, 69, 79, 89], 2):
        out.append(num(2, L(f"Welche Zahl kommt nach {x}?", f"Which number comes after {x}?", f"{x} 后面的一个数是几？"), x + 1,
                       L(f"Nach {x} kommt der nächste volle Zehner: {x + 1}.", f"After {x} comes the next ten: {x + 1}.",
                         f"{x} 后面是整十数 {x + 1}。")))
    for x in pick(rng, range(12, 90), 2):
        out.append(num(1, L(f"Welche Zahl ist 10 mehr als {x}?", f"Which number is 10 more than {x}?", f"比 {x} 多 10 的数是几？"), x + 10,
                       L(f"Ein Zehner mehr: {x} + 10 = {x + 10}.", f"One more ten: {x} + 10 = {x + 10}.", f"多一个十：{x} + 10 = {x + 10}。")))
    for _ in range(2):
        a = rng.randrange(2, 9)
        b = rng.randrange(1, 9)
        while b == a:
            b = rng.randrange(1, 9)
        nums = [10 * a + b, 10 * b + a, 10 * a + rng.choice([x for x in range(0, 10) if x != b])]
        target = max(nums)
        out.append(choice(2, L("Welche Zahl ist am größten?", "Which number is the largest?", "下面哪个数最大？"),
                          [str(n) for n in nums], nums.index(target),
                          L(f"Zuerst die Zehner vergleichen, dann die Einer: {target} ist am größten.",
                            f"Compare the tens first, then the ones: {target} is the largest.",
                            f"先比十位，再比个位：{target} 最大。")))
    return out


def g_m07(rng):
    out = []
    for _ in range(3):
        t, o = rng.randrange(1, 8), rng.randrange(1, 10)
        k = rng.randrange(1, 9 - t + 1)
        a, b = 10 * t + o, 10 * k
        out.append(num(1, L(f"{a} + {b} = ?", f"{a} + {b} = ?", f"{a} + {b} = ?"), a + b,
                       L(f"Zehner plus Zehner: {10 * t} + {b} = {10 * t + b}, dazu {o} Einer: {a + b}.",
                         f"Tens plus tens: {10 * t} + {b} = {10 * t + b}, plus {o} ones: {a + b}.",
                         f"整十加整十：{10 * t} + {b} = {10 * t + b}，再加 {o}：{a + b}。")))
    for _ in range(2):
        t = rng.randrange(2, 10)
        o = rng.randrange(1, 8)
        b = rng.randrange(1, 10 - o)
        a = 10 * t + o
        out.append(num(1, L(f"{a} + {b} = ?", f"{a} + {b} = ?", f"{a} + {b} = ?"), a + b,
                       L(f"Nur die Einer ändern sich: {o} + {b} = {o + b}, also {a + b}.",
                         f"Only the ones change: {o} + {b} = {o + b}, so {a + b}.", f"只有个位变化：{o} + {b} = {o + b}，所以是 {a + b}。")))
    for _ in range(2):
        t = rng.randrange(3, 10)
        o = rng.randrange(0, 10)
        a = 10 * t + o
        b = rng.randrange(1, t) * 10
        out.append(num(2, L(f"{a} - {b} = ?", f"{a} - {b} = ?", f"{a} - {b} = ?"), a - b,
                       L(f"Nur die Zehner ändern sich: {a} - {b} = {a - b}.", f"Only the tens change: {a} - {b} = {a - b}.",
                         f"只有十位变化：{a} - {b} = {a - b}。")))
    t = rng.randrange(2, 10)
    o = rng.randrange(3, 10)
    b = rng.randrange(1, o)
    a = 10 * t + o
    out.append(num(2, L(f"{a} - {b} = ?", f"{a} - {b} = ?", f"{a} - {b} = ?"), a - b,
                   L(f"Nur die Einer ändern sich: {o} - {b} = {o - b}, also {a - b}.", f"Only the ones change: {o} - {b} = {o - b}, so {a - b}.",
                     f"只有个位变化：{o} - {b} = {o - b}，所以是 {a - b}。")))
    return out


def g_m08(rng):
    out = []
    plus = [(a, b) for a in range(15, 80) for b in range(12, 60) if a % 10 + b % 10 >= 10 and a + b <= 100 and a % 10 and b % 10]
    minus = [(a, b) for a in range(30, 100) for b in range(12, 70) if a % 10 < b % 10 and a - b >= 5 and b % 10]
    for i, (a, b) in enumerate(pick(rng, plus, 4)):
        tb, ob = b // 10 * 10, b % 10
        expl = L(f"Erst die Zehner: {a} + {tb} = {a + tb}, dann die Einer: {a + tb} + {ob} = {a + b}.",
                 f"Tens first: {a} + {tb} = {a + tb}, then the ones: {a + tb} + {ob} = {a + b}.",
                 f"先加整十：{a} + {tb} = {a + tb}，再加个位：{a + tb} + {ob} = {a + b}。")
        if i < 3:
            out.append(num(1 if i == 0 else 2, L(f"{a} + {b} = ?", f"{a} + {b} = ?", f"{a} + {b} = ?"), a + b, expl))
        else:
            q = _plus_word(rng, a, b, a + b, 3)
            q["explanation"] = expl
            out.append(q)
    for i, (a, b) in enumerate(pick(rng, minus, 4)):
        tb, ob = b // 10 * 10, b % 10
        expl = L(f"Erst die Zehner: {a} - {tb} = {a - tb}, dann die Einer: {a - tb} - {ob} = {a - b}.",
                 f"Tens first: {a} - {tb} = {a - tb}, then the ones: {a - tb} - {ob} = {a - b}.",
                 f"先减整十：{a} - {tb} = {a - tb}，再减个位：{a - tb} - {ob} = {a - b}。")
        if i < 3:
            out.append(num(1 if i == 0 else 2, L(f"{a} - {b} = ?", f"{a} - {b} = ?", f"{a} - {b} = ?"), a - b, expl))
        else:
            q = _minus_word(rng, a, b, a - b, 3)
            q["explanation"] = expl
            out.append(q)
    return out


def _times_expl(n, k):
    adds = " + ".join([str(k)] * n)
    return L(f"{n} {MUL['de']} {k} heißt {n}-mal die {k}: {adds} = {n * k}.",
             f"{n} {MUL['en']} {k} means {n} lots of {k}: {adds} = {n * k}.",
             f"{n} {MUL['zh']} {k} 表示 {n} 个 {k} 相加：{adds} = {n * k}。")


def g_m09(rng):
    out = []
    for n, k in pick(rng, [(n, k) for n in range(2, 6) for k in range(2, 11)], 4):
        out.append(num(1, T(lambda l: f"{n} {MUL[l]} {k} = ?"), n * k, _times_expl(n, k)))
    for n, k in pick(rng, [(n, k) for n in range(3, 6) for k in range(2, 10)], 2):
        adds = " + ".join([str(k)] * n)
        out.append(num(2, L(f"{adds} = ? Rechne mit einer Malaufgabe.", f"{adds} = ? Use a multiplication.",
                            f"{adds} = ? 用乘法算。"), n * k, _times_expl(n, k)))
    animals = [(4, L("Katzen", "cats", "只猫"), L("Beine", "legs", "条腿")), (2, L("Fahrräder", "bikes", "辆自行车"), L("Räder", "wheels", "个轮子")),
               (3, L("Dreiräder", "tricycles", "辆三轮车"), L("Räder", "wheels", "个轮子"))]
    for each, what, part in pick(rng, animals, 2):
        n = rng.randrange(3, 8)
        out.append(num(2, L(f"Wie viele {part['de']} haben {n} {what['de']}?", f"How many {part['en']} do {n} {what['en']} have?",
                            f"{n} {what['zh']}一共有几{part['zh']}？"), n * each,
                       L(f"{n}-mal {each}: {n} {MUL['de']} {each} = {n * each}.", f"{n} lots of {each}: {n} {MUL['en']} {each} = {n * each}.",
                         f"{n} 个 {each}：{n} {MUL['zh']} {each} = {n * each}。")))
    return out


def g_m10(rng):
    out = []
    pairs = [(a, b) for a in range(2, 11) for b in range(2, 11)]
    for i, (a, b) in enumerate(pick(rng, pairs, 8)):
        level = 1 if max(a, b) <= 5 else 2
        if a != b:
            expl = L(f"{a} {MUL['de']} {b} = {a * b}. Tipp: {b} {MUL['de']} {a} ergibt dasselbe.",
                     f"{a} {MUL['en']} {b} = {a * b}. Tip: {b} {MUL['en']} {a} gives the same.",
                     f"{a} {MUL['zh']} {b} = {a * b}。提示：{b} {MUL['zh']} {a} 结果一样。")
        else:
            expl = L(f"{a}-mal die {a}: {a} {MUL['de']} {a} = {a * a}.", f"{a} lots of {a}: {a} {MUL['en']} {a} = {a * a}.",
                     f"{a} 个 {a}：{a} {MUL['zh']} {a} = {a * a}。")
        out.append(num(level, T(lambda l: f"{a} {MUL[l]} {b} = ?"), a * b, expl))
    for _ in range(2):
        n, k = rng.randrange(3, 10), rng.randrange(3, 10)
        nm = name(rng)
        out.append(num(2, L(f"{nm[0]} kauft {n} Packungen mit je {k} Stiften. Wie viele Stifte sind das?",
                            f"{nm[1]} buys {n} packs with {k} pencils in each. How many pencils is that?",
                            f"{nm[2]}买了 {n} 盒铅笔，每盒 {k} 支。一共有几支？"), n * k,
                       L(f"{n} Packungen zu je {k}: {n} {MUL['de']} {k} = {n * k}.", f"{n} packs of {k}: {n} {MUL['en']} {k} = {n * k}.",
                         f"{n} 盒，每盒 {k} 支：{n} {MUL['zh']} {k} = {n * k}。")))
    return out


def g_m11(rng):
    out = []
    for k, q in pick(rng, [(k, q) for k in range(2, 6) for q in range(2, 7)], 3):
        p = k * q
        out.append(num(1, L(f"{p} Bonbons werden gerecht an {k} Kinder verteilt. Wie viele bekommt jedes Kind?",
                            f"{p} sweets are shared fairly between {k} children. How many does each child get?",
                            f"{p} 颗糖平均分给 {k} 个小朋友，每人分到几颗？"), q,
                       L(f"Gerecht verteilen heißt teilen: {p} {DIV['de']} {k} = {q}, weil {q} {MUL['de']} {k} = {p}.",
                         f"Sharing fairly means dividing: {p} {DIV['en']} {k} = {q}, because {q} {MUL['en']} {k} = {p}.",
                         f"平均分用除法：{p} {DIV['zh']} {k} = {q}，因为 {q} {MUL['zh']} {k} = {p}。")))
    for k, q in pick(rng, [(k, q) for k in range(2, 6) for q in range(2, 7)], 3):
        p = k * q
        out.append(num(2, L(f"{p} Kinder bilden Gruppen zu je {k}. Wie viele Gruppen gibt es?",
                            f"{p} children make groups of {k}. How many groups are there?",
                            f"{p} 个小朋友，每 {k} 人一组，可以分成几组？"), q,
                       L(f"Wie oft passt {k} in {p}? {p} {DIV['de']} {k} = {q}.", f"How many times does {k} go into {p}? {p} {DIV['en']} {k} = {q}.",
                         f"{p} 里面有几个 {k}？{p} {DIV['zh']} {k} = {q}。")))
    for k, q in pick(rng, [(k, q) for k in range(2, 6) for q in range(2, 6)], 2):
        p = k * q
        out.append(num(1, T(lambda l: f"{p} {DIV[l]} {k} = ?"), q,
                       L(f"{q} {MUL['de']} {k} = {p}, also {p} {DIV['de']} {k} = {q}.", f"{q} {MUL['en']} {k} = {p}, so {p} {DIV['en']} {k} = {q}.",
                         f"{q} {MUL['zh']} {k} = {p}，所以 {p} {DIV['zh']} {k} = {q}。")))
    return out


def g_m12(rng):
    out = []
    for i, (d, q) in enumerate(pick(rng, [(d, q) for d in range(2, 11) for q in range(2, 11)], 10)):
        p = d * q
        out.append(num(1 if max(d, q) <= 5 else 2, T(lambda l: f"{p} {DIV[l]} {d} = ?"), q,
                       L(f"Denk an das Einmaleins: {q} {MUL['de']} {d} = {p}, also {p} {DIV['de']} {d} = {q}.",
                         f"Think of the times table: {q} {MUL['en']} {d} = {p}, so {p} {DIV['en']} {d} = {q}.",
                         f"想乘法口诀：{q} {MUL['zh']} {d} = {p}，所以 {p} {DIV['zh']} {d} = {q}。")))
    return out


# --------------------------------------------------------------------------- Klasse 3 und 4
PLACE = {"h": L("Hunderterstelle", "hundreds place", "百位"), "t": L("Zehnerstelle", "tens place", "十位"),
         "o": L("Einerstelle", "ones place", "个位")}


def g_m15(rng):
    out = []
    for x in pick(rng, range(102, 1000), 3):
        place = rng.choice("hto")
        digit = {"h": x // 100, "t": x // 10 % 10, "o": x % 10}[place]
        out.append(num(1, L(f"Welche Ziffer steht in {x} an der {PLACE[place]['de']}?", f"Which digit is in the {PLACE[place]['en']} of {x}?",
                            f"{x} 的{PLACE[place]['zh']}上是几？"), digit,
                       L(f"{x}: {x // 100} Hunderter, {x // 10 % 10} Zehner, {x % 10} Einer.",
                         f"{x}: {x // 100} hundreds, {x // 10 % 10} tens, {x % 10} ones.",
                         f"{x}：{x // 100} 个百、{x // 10 % 10} 个十、{x % 10} 个一。")))
    for h, t, o in [(rng.randrange(1, 10), rng.randrange(0, 10), rng.randrange(0, 10)) for _ in range(2)]:
        x = 100 * h + 10 * t + o
        out.append(num(1, L(f"{h} Hunderter, {t} Zehner und {o} Einer. Welche Zahl ist das?",
                            f"{h} hundreds, {t} tens and {o} ones. Which number is that?", f"{h} 个百、{t} 个十和 {o} 个一组成的数是多少？"), x,
                       L(f"{100 * h} + {10 * t} + {o} = {x}.", f"{100 * h} + {10 * t} + {o} = {x}.", f"{100 * h} + {10 * t} + {o} = {x}。")))
    for x in pick(rng, [199, 299, 399, 499, 599, 699, 799, 899, 109, 209, 309, 409], 2):
        out.append(num(2, L(f"Welche Zahl kommt nach {x}?", f"Which number comes after {x}?", f"{x} 后面的一个数是几？"), x + 1,
                       L(f"{x} + 1 = {x + 1}.", f"{x} + 1 = {x + 1}.", f"{x} + 1 = {x + 1}。")))
    for x in pick(rng, range(110, 900), 1):
        out.append(num(2, L(f"Welche Zahl ist 100 mehr als {x}?", f"Which number is 100 more than {x}?", f"比 {x} 多 100 的数是多少？"), x + 100,
                       L(f"Ein Hunderter mehr: {x} + 100 = {x + 100}.", f"One more hundred: {x} + 100 = {x + 100}.",
                         f"多一个百：{x} + 100 = {x + 100}。")))
    return out


def _column_expl_add(a, b):
    s = a + b
    return L(f"Stellenweise von rechts rechnen, Überträge nicht vergessen. Probe: {s} - {b} = {a}.",
             f"Work column by column from the right and remember to carry. Check: {s} - {b} = {a}.",
             f"从个位算起，满十进一。验算：{s} - {b} = {a}。")


def g_m16(rng):
    out = []
    pairs = [(a, b) for a in range(120, 800, 7) for b in range(110, 600, 11)
             if a + b < 1000 and (a % 10 + b % 10 >= 10 or a // 10 % 10 + b // 10 % 10 >= 10)]
    for i, (a, b) in enumerate(pick(rng, pairs, 8)):
        if i < 6:
            out.append(num(1 if i < 2 else 2, L(f"{a} + {b} = ?", f"{a} + {b} = ?", f"{a} + {b} = ?"), a + b, _column_expl_add(a, b)))
        else:
            q = _plus_word(rng, a, b, a + b, 3)
            q["explanation"] = _column_expl_add(a, b)
            out.append(q)
    return out


def _column_expl_sub(a, b):
    d = a - b
    return L(f"Stellenweise von rechts rechnen; reicht eine Stelle nicht, einen Zehner oder Hunderter entbündeln. Probe: {d} + {b} = {a}.",
             f"Work column by column from the right; if a digit is too small, exchange a ten or a hundred. Check: {d} + {b} = {a}.",
             f"从个位算起，不够减就向前一位借一。验算：{d} + {b} = {a}。")


def g_m17(rng):
    out = []
    pairs = [(a, b) for a in range(300, 1000, 13) for b in range(110, 700, 17)
             if a - b > 20 and (a % 10 < b % 10 or a // 10 % 10 < b // 10 % 10)]
    for i, (a, b) in enumerate(pick(rng, pairs, 8)):
        if i < 6:
            out.append(num(1 if i < 2 else 2, L(f"{a} - {b} = ?", f"{a} - {b} = ?", f"{a} - {b} = ?"), a - b, _column_expl_sub(a, b)))
        else:
            q = _minus_word(rng, a, b, a - b, 3)
            q["explanation"] = _column_expl_sub(a, b)
            out.append(q)
    return out


def g_m18(rng):
    out = []
    cases = [(d * q + r, d, q, r) for d in range(3, 10) for q in range(2, 10) for r in range(1, d)]
    for a, d, q, r in pick(rng, cases, 4):
        out.append(num(1, L(f"{a} : {d} = {q} Rest ?", f"{a} ÷ {d} = {q} remainder ?", f"{a} ÷ {d} = {q}……?"), r,
                       L(f"{q} · {d} = {q * d}, {a} - {q * d} = {r}.", f"{q} × {d} = {q * d}, {a} - {q * d} = {r}.",
                         f"{q} × {d} = {q * d}，{a} - {q * d} = {r}。")))
    for a, d, q, r in pick(rng, cases, 3):
        out.append(num(2, L(f"{a} : {d} = ? Rest ? (Ergebnis und Rest mit ; trennen)", f"{a} ÷ {d} = ? remainder ? (separate them with ;)",
                            f"{a} ÷ {d} = ?……?（商和余数之间用分号隔开）"), f"{q},{r}",
                       L(f"{q} · {d} = {q * d}, {a} - {q * d} = {r}. Also {q} Rest {r}.",
                         f"{q} × {d} = {q * d}, {a} - {q * d} = {r}. So {q} remainder {r}.",
                         f"{q} × {d} = {q * d}，{a} - {q * d} = {r}，所以商 {q} 余 {r}。")))
    a, d, q, r = rng.choice([c for c in cases if c[1] in (4, 5, 6)])
    out.append(num(3, L(f"{a} Kinder fahren mit Autos zum Ausflug. In jedes Auto passen {d} Kinder. Wie viele Autos braucht man mindestens?",
                        f"{a} children go on a trip by car. Each car takes {d} children. How many cars are needed at least?",
                        f"{a} 个小朋友坐车去郊游，每辆车坐 {d} 人，至少需要几辆车？"), q + 1,
                   L(f"{a} : {d} = {q} Rest {r}. Für die {r} übrigen Kinder braucht man noch ein Auto: {q + 1}.",
                     f"{a} ÷ {d} = {q} remainder {r}. The {r} children left over need one more car: {q + 1}.",
                     f"{a} ÷ {d} = {q}……{r}，剩下的 {r} 人还要一辆车，所以要 {q + 1} 辆。")))
    return out


def g_m19(rng):
    out = []
    for i in range(5):
        a = rng.randrange(112, 400)
        b = rng.randrange(2, 10)
        if a * b >= 10000:
            continue
        h, t, o = a // 100, a // 10 % 10, a % 10
        out.append(num(1 if i < 2 else 2, T(lambda l: f"{fi(a, l)} {MUL[l]} {b} = ?"), a * b,
                       T(lambda l: {"de": f"Zerlegen: {h * 100} · {b} = {fi(h * 100 * b, l)}, {t * 10} · {b} = {t * 10 * b}, {o} · {b} = {o * b}; zusammen {fi(a * b, l)}.",
                                    "en": f"Split it up: {h * 100} × {b} = {fi(h * 100 * b, l)}, {t * 10} × {b} = {t * 10 * b}, {o} × {b} = {o * b}; together {fi(a * b, l)}.",
                                    "zh": f"拆开算：{h * 100} × {b} = {h * 100 * b}，{t * 10} × {b} = {t * 10 * b}，{o} × {b} = {o * b}，合起来是 {a * b}。"}[l])))
    for _ in range(3):
        a = rng.randrange(12, 60)
        b = rng.randrange(12, 40)
        b1, b0 = b // 10, b % 10
        out.append(num(3, T(lambda l: f"{a} {MUL[l]} {b} = ?"), a * b,
                       T(lambda l: {"de": f"{a} · {b1 * 10} = {fi(a * b1 * 10, l)} und {a} · {b0} = {a * b0}; zusammen {fi(a * b, l)}.",
                                    "en": f"{a} × {b1 * 10} = {fi(a * b1 * 10, l)} and {a} × {b0} = {a * b0}; together {fi(a * b, l)}.",
                                    "zh": f"{a} × {b1 * 10} = {a * b1 * 10}，{a} × {b0} = {a * b0}，合起来是 {a * b}。"}[l])))
    return out


def g_m20(rng):
    out = []
    for i in range(6):
        d = rng.randrange(2, 10)
        q = rng.randrange(101, 999 // d + 1)
        p = d * q
        out.append(num(1 if i < 2 else 2, T(lambda l: f"{fi(p, l)} {DIV[l]} {d} = ?"), q,
                       T(lambda l: {"de": f"Stellenweise von links teilen. Probe: {q} · {d} = {fi(p, l)}.",
                                    "en": f"Divide digit by digit from the left. Check: {q} × {d} = {fi(p, l)}.",
                                    "zh": f"从最高位除起。验算：{q} × {d} = {p}。"}[l])))
    for _ in range(2):
        d = rng.randrange(3, 9)
        q = rng.randrange(12, 60)
        p = d * q
        nm = name(rng)
        out.append(num(2, L(f"{nm[0]} teilt {p} Sammelkarten gerecht auf {d} Freunde auf. Wie viele bekommt jeder?",
                            f"{nm[1]} shares {p} trading cards fairly between {d} friends. How many does each friend get?",
                            f"{nm[2]}把 {p} 张卡片平均分给 {d} 个朋友，每人分到几张？"), q,
                       L(f"{p} : {d} = {q}. Probe: {q} · {d} = {p}.", f"{p} ÷ {d} = {q}. Check: {q} × {d} = {p}.",
                         f"{p} ÷ {d} = {q}。验算：{q} × {d} = {p}。")))
    return out


# --------------------------------------------------------------------------- Klasse 5
def g_m25(rng):
    out = []
    specs = [(10, L("Zehner", "the nearest ten", "十位"), range(101, 1000)),
             (100, L("Hunderter", "the nearest hundred", "百位"), range(1001, 10000)),
             (1000, L("Tausender", "the nearest thousand", "千位"), range(10001, 100000))]
    for i in range(8):
        unit, word, rangex = specs[i % 3]
        x = rng.choice(rangex)
        while x % unit == 0:
            x = rng.choice(rangex)
        down = x // unit * unit
        rounded = down + unit if x - down >= unit // 2 else down
        digit = x // (unit // 10) % 10
        up = digit >= 5
        out.append(num(1 if unit == 10 else 2,
                       T(lambda l: {"de": f"Runde {fi(x, l)} auf {word['de']}.", "en": f"Round {fi(x, l)} to {word['en']}.",
                                    "zh": f"把 {x} 四舍五入到{word['zh']}，约是多少？"}[l]), rounded,
                       T(lambda l: {"de": f"Die Ziffer rechts daneben ist {digit}, also {'aufrunden' if up else 'abrunden'}: {fi(rounded, l)}.",
                                    "en": f"The digit to the right is {digit}, so round {'up' if up else 'down'}: {fi(rounded, l)}.",
                                    "zh": f"看下一位是 {digit}，{'五入' if up else '四舍'}，结果是 {rounded}。"}[l])))
    return out


def _divisors(n):
    return [d for d in range(1, n + 1) if n % d == 0]


def g_m26(rng):
    out = []
    for a, b in pick(rng, [(a, b) for a in range(2, 11) for b in range(a + 1, 13) if a * b // gcd(a, b) <= 40], 3):
        lcm = a * b // gcd(a, b)
        ma = ", ".join(str(a * i) for i in range(1, lcm // a + 1))
        mb = ", ".join(str(b * i) for i in range(1, lcm // b + 1))
        out.append(num(2, L(f"Was ist das kleinste gemeinsame Vielfache von {a} und {b}?", f"What is the lowest common multiple of {a} and {b}?",
                            f"{a} 和 {b} 的最小公倍数是多少？"), lcm,
                       L(f"Vielfache von {a}: {ma}. Vielfache von {b}: {mb}. Das erste gemeinsame ist {lcm}.",
                         f"Multiples of {a}: {ma}. Multiples of {b}: {mb}. The first one they share is {lcm}.",
                         f"{a} 的倍数：{ma}；{b} 的倍数：{mb}。第一个相同的是 {lcm}。")))
    for n in pick(rng, [6, 8, 10, 15, 16, 18, 20, 24, 28, 30], 2):
        ds = _divisors(n)
        out.append(num(2, L(f"Wie viele Teiler hat die Zahl {n}?", f"How many factors does {n} have?", f"{n} 有几个因数？"), len(ds),
                       L(f"Die Teiler von {n} sind {', '.join(map(str, ds))}. Das sind {len(ds)}.",
                         f"The factors of {n} are {', '.join(map(str, ds))}. That is {len(ds)}.",
                         f"{n} 的因数有 {'、'.join(map(str, ds))}，一共 {len(ds)} 个。")))
    for k, n in pick(rng, [(k, n) for k in range(3, 10) for n in range(3, 9)], 2):
        out.append(num(1, L(f"Wie heißt das {n}. Vielfache von {k}? ({k} ist das erste)", f"What is the {n}th multiple of {k}? ({k} is the first)",
                            f"{k} 的第 {n} 个倍数是多少？（{k} 是第 1 个）"), k * n,
                       L(f"{n} · {k} = {k * n}.", f"{n} × {k} = {k * n}.", f"{n} × {k} = {k * n}。")))
    for _ in range(2):
        n = rng.choice([12, 18, 20, 24, 30, 36])
        ds = _divisors(n)
        yes = rng.choice([d for d in ds if 2 < d < n])
        nos = [x for x in range(2, n) if n % x and x not in ds]
        opts = [yes] + pick(rng, nos, 2)
        rng.shuffle(opts)
        out.append(choice(1, L(f"Welche Zahl ist ein Teiler von {n}?", f"Which number is a factor of {n}?", f"哪个数是 {n} 的因数？"),
                          [str(o) for o in opts], opts.index(yes),
                          L(f"{n} : {yes} = {n // yes} ohne Rest.", f"{n} ÷ {yes} = {n // yes} with no remainder.",
                            f"{n} ÷ {yes} = {n // yes}，没有余数。")))
    return out


def g_m13(rng):
    out = []
    things = [L("Pizza", "pizza", "披萨"), L("Kuchen", "cake", "蛋糕"), L("Schokoladentafel", "chocolate bar", "巧克力")]
    for n, k in pick(rng, [(n, k) for n in range(3, 11) for k in range(1, n)], 3):
        th = rng.choice(things)
        art = {"Pizza": "Eine", "Kuchen": "Ein", "Schokoladentafel": "Eine"}[th["de"]]
        out.append(num(1, L(f"{art} {th['de']} wird in {n} gleich große Stücke geteilt. {k} Stücke werden gegessen. Welcher Bruchteil wurde gegessen?",
                            f"A {th['en']} is cut into {n} equal pieces. {k} pieces are eaten. What fraction was eaten?",
                            f"一块{th['zh']}平均分成 {n} 份，吃掉了 {k} 份。吃掉的是几分之几？"), f"{k}/{n}",
                       L(f"{k} von {n} gleichen Teilen: {k}/{n}.", f"{k} out of {n} equal parts: {k}/{n}.", f"{n} 份里的 {k} 份是 {k}/{n}。")))
    for a, b in pick(rng, [(a, b) for b in range(3, 13) for a in range(1, b)], 2):
        which = rng.choice(["num", "den"])
        ans = a if which == "num" else b
        out.append(num(1, L(f"Wie heißt der {'Zähler' if which == 'num' else 'Nenner'} von {a}/{b}?",
                            f"What is the {'numerator' if which == 'num' else 'denominator'} of {a}/{b}?",
                            f"{a}/{b} 的{'分子' if which == 'num' else '分母'}是几？"), ans,
                       L(f"Der Zähler steht oben ({a}), der Nenner unten ({b}).", f"The numerator is on top ({a}), the denominator at the bottom ({b}).",
                         f"分子在上面（{a}），分母在下面（{b}）。")))
    for a, b in pick(rng, [(a, b) for a in range(2, 10) for b in range(2, 10) if a < b], 3):
        out.append(choice(2, L(f"Was ist größer: 1/{a} oder 1/{b}?", f"Which is larger: 1/{a} or 1/{b}?", f"1/{a} 和 1/{b} 哪个大？"),
                          [f"1/{a}", f"1/{b}"], 0,
                          L(f"Bei weniger Teilen ist jedes Teil größer: 1/{a} ist größer als 1/{b}.",
                            f"Fewer parts means each part is bigger: 1/{a} is larger than 1/{b}.",
                            f"分的份数越少，每份越大：1/{a} 比 1/{b} 大。")))
    return out


# --------------------------------------------------------------------------- Klasse 6
def g_m14(rng):
    out = []
    for i, (n, a, b) in enumerate(pick(rng, [(n, a, b) for n in range(3, 13) for a in range(1, n) for b in range(1, n) if a + b < n], 5)):
        out.append(num(1 if i < 2 else 2, L(f"{a}/{n} + {b}/{n} = ?", f"{a}/{n} + {b}/{n} = ?", f"{a}/{n} + {b}/{n} = ?"), f"{a + b}/{n}",
                       L(f"Gleicher Nenner: nur die Zähler addieren, {a} + {b} = {a + b}. Ergebnis {a + b}/{n}.",
                         f"Same denominator: just add the numerators, {a} + {b} = {a + b}. Result {a + b}/{n}.",
                         f"分母相同，分子相加：{a} + {b} = {a + b}，结果是 {a + b}/{n}。")))
    for i, (n, a, b) in enumerate(pick(rng, [(n, a, b) for n in range(3, 13) for a in range(2, n + 1) for b in range(1, a)], 3)):
        out.append(num(2, L(f"{a}/{n} - {b}/{n} = ?", f"{a}/{n} - {b}/{n} = ?", f"{a}/{n} - {b}/{n} = ?"), f"{a - b}/{n}",
                       L(f"Gleicher Nenner: nur die Zähler subtrahieren, {a} - {b} = {a - b}. Ergebnis {a - b}/{n}.",
                         f"Same denominator: just subtract the numerators, {a} - {b} = {a - b}. Result {a - b}/{n}.",
                         f"分母相同，分子相减：{a} - {b} = {a - b}，结果是 {a - b}/{n}。")))
    return out


def g_m21(rng):
    out = []
    reduced = [(p, q) for q in range(3, 10) for p in range(1, q) if gcd(p, q) == 1]
    for p, q in pick(rng, reduced, 4):
        k = rng.randrange(2, 6)
        out.append(num(2, L(f"Kürze {p * k}/{q * k} vollständig.", f"Simplify {p * k}/{q * k} as far as possible.", f"把 {p * k}/{q * k} 约成最简分数。"),
                       f"{p}/{q}", L(f"Zähler und Nenner durch {k} teilen: {p}/{q}.", f"Divide top and bottom by {k}: {p}/{q}.",
                                     f"分子分母同时除以 {k}：{p}/{q}。"), qtype="short"))
    for p, q in pick(rng, reduced, 3):
        k = rng.randrange(2, 6)
        out.append(num(1, L(f"Erweitere {p}/{q} auf den Nenner {q * k}. Wie heißt der Zähler?",
                            f"Expand {p}/{q} to the denominator {q * k}. What is the numerator?", f"把 {p}/{q} 扩分成分母是 {q * k} 的分数，分子是几？"),
                       p * k, L(f"{q} · {k} = {q * k}, also auch den Zähler mal {k}: {p} · {k} = {p * k}.",
                                f"{q} × {k} = {q * k}, so multiply the numerator by {k} too: {p} × {k} = {p * k}.",
                                f"{q} × {k} = {q * k}，分子也乘 {k}：{p} × {k} = {p * k}。")))
    p, q = rng.choice(reduced)
    ks = pick(rng, range(2, 6), 3)
    right = f"{p * ks[0]}/{q * ks[0]}"
    wrong1 = f"{p * ks[1] + 1}/{q * ks[1]}"
    wrong2 = f"{p + ks[2]}/{q + ks[2]}"
    opts = [right, wrong1, wrong2]
    rng.shuffle(opts)
    out.append(choice(2, L(f"Welcher Bruch ist genauso groß wie {p}/{q}?", f"Which fraction is equal to {p}/{q}?", f"哪个分数和 {p}/{q} 相等？"),
                      opts, opts.index(right),
                      L(f"Zähler und Nenner mit {ks[0]} malnehmen: {right}.", f"Multiply top and bottom by {ks[0]}: {right}.",
                        f"分子分母同时乘 {ks[0]}：{right}。")))
    return out


def g_m24(rng):
    out = []
    dens = [2, 3, 4, 5, 6, 8, 10, 12]
    cands = []
    for b in dens:
        for d in dens:
            if b >= d or (d % b and b % d and b * d > 30):
                continue
            for a in range(1, b):
                for c in range(1, d):
                    if gcd(a, b) == 1 and gcd(c, d) == 1:
                        cands.append((a, b, c, d))
    for i, (a, b, c, d) in enumerate(pick(rng, cands, 14)):
        x, y = Fraction(a, b), Fraction(c, d)
        minus = i >= 5 and x != y
        if minus and x < y:
            x, y = y, x
        res = x - y if minus else x + y
        if res <= 0 or res >= 1:   # Ergebnis echt zwischen 0 und 1, damit keine gemischten Zahlen nötig sind
            continue
        l = x.denominator * y.denominator // gcd(x.denominator, y.denominator)
        xn, yn = x.numerator * (l // x.denominator), y.numerator * (l // y.denominator)
        rn = xn - yn if minus else xn + yn
        op = "-" if minus else "+"
        reducible = gcd(rn, l) != 1
        tail_de = f" = {canon_frac(res)} (gekürzt)" if reducible else ""
        tail_en = f" = {canon_frac(res)} (simplified)" if reducible else ""
        tail_zh = f" = {canon_frac(res)}（约分）" if reducible else ""
        prompt = f"{canon_frac(x)} {op} {canon_frac(y)} = ?"
        out.append(num(2 if not minus else 3, L(prompt, prompt, prompt), canon_frac(res),
                       L(f"Hauptnenner {l}: {xn}/{l} {op} {yn}/{l} = {rn}/{l}{tail_de}.",
                         f"Common denominator {l}: {xn}/{l} {op} {yn}/{l} = {rn}/{l}{tail_en}.",
                         f"通分成 {l}：{xn}/{l} {op} {yn}/{l} = {rn}/{l}{tail_zh}。")))
    return out


def g_m22(rng):
    out = []
    for k in pick(rng, range(1, 10), 2):
        dec = Decimal(k) / 10
        out.append(num(1, L(f"Schreibe {k} Zehntel als Dezimalzahl.", f"Write {k} tenths as a decimal.", f"把 {k} 个十分之一写成小数。"),
                       canon_dec(dec), T(lambda l: {"de": f"{k} Zehntel = {fd(dec, l)}.", "en": f"{k} tenths = {fd(dec, l)}.",
                                                    "zh": f"{k} 个十分之一是 {fd(dec, l)}。"}[l])))
    for k in pick(rng, [x for x in range(11, 100) if x % 10], 2):
        dec = Decimal(k) / 100
        out.append(num(2, L(f"Schreibe {k} Hundertstel als Dezimalzahl.", f"Write {k} hundredths as a decimal.", f"把 {k} 个百分之一写成小数。"),
                       canon_dec(dec), T(lambda l: {"de": f"{k} Hundertstel = {fd(dec, l)}.", "en": f"{k} hundredths = {fd(dec, l)}.",
                                                    "zh": f"{k} 个百分之一是 {fd(dec, l)}。"}[l])))
    for (p, q) in pick(rng, [(1, 2), (1, 4), (3, 4), (1, 5), (2, 5), (3, 5), (4, 5), (3, 10), (7, 10), (1, 20)], 2):
        dec = Decimal(p) / Decimal(q)
        out.append(num(2, L(f"Schreibe {p}/{q} als Dezimalzahl.", f"Write {p}/{q} as a decimal.", f"把 {p}/{q} 写成小数。"), canon_dec(dec),
                       T(lambda l: {"de": f"{p}/{q} = {p * (100 // q) if 100 % q == 0 else p}/{100 if 100 % q == 0 else q} = {fd(dec, l)}.",
                                    "en": f"{p}/{q} = {p * (100 // q) if 100 % q == 0 else p}/{100 if 100 % q == 0 else q} = {fd(dec, l)}.",
                                    "zh": f"{p}/{q} = {p * (100 // q) if 100 % q == 0 else p}/{100 if 100 % q == 0 else q} = {fd(dec, l)}。"}[l])))
    for _ in range(2):
        whole = rng.randrange(0, 10)
        a = rng.randrange(1, 10)
        b = rng.randrange(1, 10)
        opts = [Decimal(f"{whole}.{a}"), Decimal(f"{whole}.0{b}"), Decimal(f"{whole}.{max(a - 1, 0)}{b}")]
        if len(set(opts)) < 3:
            continue
        big = max(opts)
        out.append(choice(2, L("Welche Zahl ist am größten?", "Which number is the largest?", "哪个数最大？"),
                          [T(lambda l, o=o: fd(o, l)) for o in opts], opts.index(big),
                          T(lambda l: {"de": f"Stelle für Stelle vergleichen, zuerst die Zehntel: {fd(big, l)} ist am größten.",
                                       "en": f"Compare place by place, tenths first: {fd(big, l)} is the largest.",
                                       "zh": f"从十分位开始逐位比较：{fd(big, l)} 最大。"}[l])))
    return out


def g_m23(rng):
    out = []
    for i in range(6):
        a = Decimal(rng.randrange(11, 99)) / 10 if i < 3 else Decimal(rng.randrange(101, 999)) / 100
        b = Decimal(rng.randrange(11, 99)) / 10 if i % 2 else Decimal(rng.randrange(11, 99)) / 100
        minus = i in (2, 4, 5)
        if minus and b > a:
            a, b = b, a
        res = a - b if minus else a + b
        op = "-" if minus else "+"
        out.append(num(1 if i < 2 else 2, T(lambda l: f"{fd(a, l)} {op} {fd(b, l)} = ?"), canon_dec(res),
                       T(lambda l: {"de": f"Komma unter Komma schreiben, dann stellenweise rechnen: {fd(a, l)} {op} {fd(b, l)} = {fd(res, l)}.",
                                    "en": f"Line up the decimal points, then calculate column by column: {fd(a, l)} {op} {fd(b, l)} = {fd(res, l)}.",
                                    "zh": f"小数点对齐，再逐位计算：{fd(a, l)} {op} {fd(b, l)} = {fd(res, l)}。"}[l])))
    items = [(L("Ein Eis", "An ice cream", "一个冰淇淋"), L("ein Saft", "a juice", "一瓶果汁")),
             (L("Ein Heft", "An exercise book", "一本练习本"), L("ein Radiergummi", "a rubber", "一块橡皮")),
             (L("Ein Brötchen", "A bread roll", "一个面包"), L("ein Kakao", "a hot chocolate", "一杯可可"))]
    for x, y in pick(rng, items, 2):
        a = Decimal(rng.randrange(80, 350)) / 100
        b = Decimal(rng.randrange(50, 250)) / 100
        s = a + b
        out.append(num(2, T(lambda l: {"de": f"{x['de']} kostet {euro(a, l)}, {y['de']} kostet {euro(b, l)}. Wie viel kostet beides zusammen (in €)?",
                                      "en": f"{x['en']} costs {euro(a, l)} and {y['en']} costs {euro(b, l)}. How much do they cost together (in €)?",
                                      "zh": f"{x['zh']} {euro(a, l)}，{y['zh']} {euro(b, l)}，一共多少欧元？"}[l]), canon_dec(s),
                       T(lambda l: {"de": f"{f2(a, l)} + {f2(b, l)} = {f2(s, l)}.", "en": f"{f2(a, l)} + {f2(b, l)} = {f2(s, l)}.",
                                    "zh": f"{f2(a, l)} + {f2(b, l)} = {f2(s, l)}。"}[l])))
    pay = Decimal(rng.choice([5, 10]))
    cost = Decimal(rng.randrange(120, int(pay * 100) - 50)) / 100
    change = pay - cost
    nm = name(rng)
    out.append(num(3, T(lambda l: {"de": f"{nm[0]} bezahlt {euro(cost, l)} mit einem {int(pay)}-Euro-Schein. Wie viel Rückgeld bekommt {nm[0]} (in €)?",
                                  "en": f"{nm[1]} pays {euro(cost, l)} with a {int(pay)} euro note. How much change does {nm[1]} get (in €)?",
                                  "zh": f"{nm[2]}买东西花了 {euro(cost, l)}，付了一张 {int(pay)} 欧元的纸币，应找回多少欧元？"}[l]),
                   canon_dec(change),
                   T(lambda l: {"de": f"{f2(pay, l)} - {f2(cost, l)} = {f2(change, l)}.", "en": f"{f2(pay, l)} - {f2(cost, l)} = {f2(change, l)}.",
                                "zh": f"{f2(pay, l)} - {f2(cost, l)} = {f2(change, l)}。"}[l])))
    return out


GENERATORS = {name[2:]: fn for name, fn in globals().items() if name.startswith("g_m") and callable(fn)}


def extra_questions(tid: str, existing_prompts: set[str], seed: int = 2026) -> list[dict]:
    """Zusätzliche Aufgaben für ein Thema; Dubletten (auch zu den handgeschriebenen) werden ausgelassen."""
    fn = GENERATORS.get(tid)
    if not fn:
        return []
    rng = random.Random(f"{seed}-{tid}")
    out, seen = [], set(existing_prompts)
    for q in fn(rng):
        key = q["prompt"]["de"]
        if key in seen:
            continue
        seen.add(key)
        out.append(q)
    return out
