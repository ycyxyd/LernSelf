"""OpenAI-kompatibler Demo-Dienst für Store-Screenshots: feste Lernpfade auf Deutsch, Englisch und Chinesisch."""
import json, sys, time
from http.server import BaseHTTPRequestHandler, HTTPServer

T = {
 "de": {"title": "Brüche addieren und subtrahieren", "description": "Von Teilern und Vielfachen bis zu ungleichnamigen Brüchen.",
        "units": ["Grundlagen", "Addieren und Subtrahieren"],
        "topics": [("Teiler und Vielfache", 5, "Ein Teiler geht ohne Rest in eine Zahl auf.", "Ich kann Teiler und Vielfache finden."),
                   ("Brüche erweitern und kürzen", 6, "Zähler und Nenner mit derselben Zahl malnehmen oder teilen.", "Ich kann Brüche erweitern und kürzen."),
                   ("Gleichnamige Brüche addieren", 6, "Bei gleichem Nenner nur die Zähler addieren.", "Ich kann gleichnamige Brüche addieren."),
                   ("Hauptnenner finden", 6, "Der Hauptnenner ist das kleinste gemeinsame Vielfache der Nenner.", "Ich kann den Hauptnenner bestimmen."),
                   ("Ungleichnamige Brüche addieren und subtrahieren", 6, "Erst gleichnamig machen, dann rechnen.", "Ich kann ungleichnamige Brüche addieren und subtrahieren.")],
        "q": [("1/4 + 2/4 = ?", "3/4", "Gleicher Nenner: die Zähler addieren, 1 + 2 = 3."),
              ("Was ist das kleinste gemeinsame Vielfache von 4 und 6?", "12", "Vielfache von 4: 4, 8, 12. Vielfache von 6: 6, 12. Das erste gemeinsame ist 12."),
              ("Welcher Bruch ist so groß wie 3/4?", ["6/8", "3/8", "4/3"], "Mit 2 erweitern: 3·2 = 6 und 4·2 = 8."),
              ("1/2 + 1/3 = ?", "5/6", "Hauptnenner 6: 3/6 + 2/6 = 5/6."),
              ("3/4 - 1/6 = ?", "7/12", "Hauptnenner 12: 9/12 - 2/12 = 7/12.")]},
 "en": {"title": "Adding and subtracting fractions", "description": "From factors and multiples to fractions with different denominators.",
        "units": ["Basics", "Adding and subtracting"],
        "topics": [("Factors and multiples", 5, "A factor divides a number with no remainder.", "I can find factors and multiples."),
                   ("Equivalent fractions", 6, "Multiply or divide top and bottom by the same number.", "I can expand and simplify fractions."),
                   ("Adding fractions with the same denominator", 6, "Same denominator: just add the numerators.", "I can add fractions with the same denominator."),
                   ("Finding a common denominator", 6, "The common denominator is the lowest common multiple of the denominators.", "I can find the common denominator."),
                   ("Adding and subtracting unlike fractions", 6, "First make the denominators equal, then calculate.", "I can add and subtract unlike fractions.")],
        "q": [("1/4 + 2/4 = ?", "3/4", "Same denominator: add the numerators, 1 + 2 = 3."),
              ("What is the lowest common multiple of 4 and 6?", "12", "Multiples of 4: 4, 8, 12. Multiples of 6: 6, 12. The first shared one is 12."),
              ("Which fraction is equal to 3/4?", ["6/8", "3/8", "4/3"], "Multiply top and bottom by 2: 6/8."),
              ("1/2 + 1/3 = ?", "5/6", "Common denominator 6: 3/6 + 2/6 = 5/6."),
              ("3/4 - 1/6 = ?", "7/12", "Common denominator 12: 9/12 - 2/12 = 7/12.")]},
 "zh": {"title": "分数的加法和减法", "description": "从因数、倍数一直学到异分母分数的加减。",
        "units": ["基础", "加法和减法"],
        "topics": [("因数和倍数", 5, "一个数的因数能把它整除，没有余数。", "我会找因数和倍数。"),
                   ("分数的扩分和约分", 6, "分子和分母同时乘以或除以同一个数。", "我会扩分和约分。"),
                   ("同分母分数相加", 6, "分母相同时，只把分子相加。", "我会计算同分母分数的加法。"),
                   ("找公分母", 6, "公分母是各个分母的最小公倍数。", "我会找公分母。"),
                   ("异分母分数的加减", 6, "先通分，再计算。", "我会计算异分母分数的加减。")],
        "q": [("1/4 + 2/4 = ?", "3/4", "分母相同，分子相加：1 + 2 = 3。"),
              ("4 和 6 的最小公倍数是多少？", "12", "4 的倍数：4、8、12；6 的倍数：6、12。第一个相同的是 12。"),
              ("哪个分数和 3/4 一样大？", ["6/8", "3/8", "4/3"], "分子分母同时乘 2：6/8。"),
              ("1/2 + 1/3 = ?", "5/6", "通分成 6：3/6 + 2/6 = 5/6。"),
              ("3/4 - 1/6 = ?", "7/12", "通分成 12：9/12 - 2/12 = 7/12。")]},
}

def lang_of(text):
    for key, name in (("de", "German"), ("en", "English"), ("zh", "Chinese")):
        if f"text field: {name}" in text or f"text field: {key}" in text:
            return key
    return "zh" if "Chinese" in text else "en" if "English" in text else "de"

def outline(lang):
    t = T[lang]; tp = t["topics"]
    def topic(i, prereq):
        name, grade, summary, goal = tp[i]
        return {"key": f"k{i+1}", "name": name, "grade": grade, "summary": summary, "goals": [goal], "prerequisites": prereq}
    return {"title": t["title"], "description": t["description"], "units": [
        {"name": t["units"][0], "topics": [topic(0, []), topic(1, ["k1"])]},
        {"name": t["units"][1], "topics": [topic(2, []), topic(3, ["k1", "k2"]), topic(4, ["k3", "k4"])]}]}

def questions(lang):
    out = []
    for i, (prompt, ans, expl) in enumerate(T[lang]["q"]):
        level = [1, 1, 2, 2, 3][i]
        if isinstance(ans, list):
            out.append({"level": level, "type": "choice", "prompt": prompt, "answer": "A", "explanation": expl,
                        "choices": [{"key": k, "text": x} for k, x in zip("ABC", ans)]})
        else:
            out.append({"level": level, "type": "numeric", "prompt": prompt, "answer": ans, "explanation": expl})
    return {"questions": out}

TUTOR = {
 "de": "Gute Frage! Zähl in Viererschritten: 4, 8, 12, 16 … Jede dieser Zahlen ist ein Vielfaches von 4. Ein Trick: Rechne 4 · 1, 4 · 2, 4 · 3 und so weiter. Was kommt nach 16?",
 "en": "Good question! Count in steps of four: 4, 8, 12, 16 … Each of these numbers is a multiple of 4. A trick: work out 4 × 1, 4 × 2, 4 × 3 and so on. What comes after 16?",
 "zh": "问得好！我们四个四个地数：4、8、12、16……这些数都是 4 的倍数。小窍门：算 4 × 1、4 × 2、4 × 3，依次往下。16 后面是多少呢？",
}

def tutor_lang(messages):
    text = " ".join(m.get("content", "") for m in messages)
    if any("\u4e00" <= ch <= "\u9fff" for ch in text[-400:]): return "zh"
    return "en" if "multiples" in text or "English" in text[:2000] and "German" not in text[:2000] else "de"

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if body.get("stream"):
            text = TUTOR[tutor_lang(body["messages"])]
            self.send_response(200); self.send_header("Content-Type", "text/event-stream"); self.end_headers()
            for i in range(0, len(text), 12):
                chunk = {"choices": [{"delta": {"content": text[i:i+12]}}]}
                self.wfile.write(f"data: {json.dumps(chunk, ensure_ascii=False)}\n\n".encode()); self.wfile.flush(); time.sleep(0.02)
            self.wfile.write(b"data: [DONE]\n\n"); return
        system, user = body["messages"][0]["content"], body["messages"][1]["content"]
        time.sleep(float(sys.argv[2]) if len(sys.argv) > 2 else 0.2)
        lang = lang_of(user)
        out = outline(lang) if "learning paths" in system else questions(lang)
        data = json.dumps({"choices": [{"message": {"content": json.dumps(out, ensure_ascii=False)}}]}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)

HTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
