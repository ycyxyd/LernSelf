// Store-Screenshots mit Überschrift aus den Rohbildern erzeugen
const { chromium } = require("playwright");
const fs = require("fs"); const path = require("path");
const RAW = process.argv[2], OUT = process.argv[3];
const SCREENS = ["1-home", "2-path", "4-feedback", "5-tutor", "6-words", "7-parent"];
const CAP = {
  de: [["Jeden Tag ein klarer Plan", "Was heute dran ist, steht schon da"],
       ["Ein Lernpfad für jedes Ziel", "Passend zu Klasse und Bundesland"],
       ["Aus Fehlern lernen", "Sofort sehen, wie es richtig geht"],
       ["Ein KI-Tutor, der Hinweise gibt", "Er verrät nicht gleich die Lösung"],
       ["Englisch-Vokabeln mit System", "Wiederholen, bevor man vergisst"],
       ["Eltern sehen den Fortschritt", "Mit PIN, Zeitlimit und ohne Werbung"]],
  en: [["A clear plan every day", "Today's tasks are ready to go"],
       ["A learning path for any goal", "Matched to the German school year"],
       ["Learn from mistakes", "See the right way straight away"],
       ["An AI tutor that gives hints", "It does not just give away the answer"],
       ["English vocabulary, step by step", "Review words before they are forgotten"],
       ["Parents see the progress", "With PIN, time limit and no ads"]],
  zh: [["每天都有清楚的学习计划", "今天学什么，一打开就知道"],
       ["为每个目标生成学习路径", "按德国的年级和联邦州安排"],
       ["从错题里学会", "马上看到正确的解法"],
       ["AI 助教只给提示", "引导孩子自己想出答案"],
       ["科学记英语单词", "在快忘记之前复习"],
       ["家长随时了解进度", "有家长 PIN、时间限制，没有广告"]],
};
// name, width, height, raw device, image width share, image top share
const TARGETS = [
  ["ios-iphone-6.9", 1290, 2796, "phone", 0.78, 0.205],
  ["ios-ipad-13", 2064, 2752, "tablet", 0.80, 0.175],
  ["play-phone", 1080, 1920, "phone", 0.70, 0.215],
  ["play-tablet-10", 1600, 2560, "tablet", 0.82, 0.19],
];
const html = (w, h, img, title, sub, iw, top) => `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}
  body{background:linear-gradient(165deg,#2d5be3 0%,#1e44b8 62%,#16348f 100%);font-family:Inter,"Noto Sans","Noto Sans CJK SC","Noto Sans SC",system-ui,sans-serif;color:#fff;position:relative}
  .cap{position:absolute;left:${w * 0.08}px;right:${w * 0.08}px;top:${h * 0.055}px;text-align:center}
  h1{margin:0;font-size:${Math.round(w * 0.074)}px;line-height:1.12;font-weight:750;letter-spacing:-0.01em}
  p{margin:${Math.round(w * 0.022)}px 0 0;font-size:${Math.round(w * 0.04)}px;line-height:1.3;color:#dbe4ff;font-weight:500}
  .dev{position:absolute;left:${(w - w * iw) / 2}px;top:${h * top}px;width:${w * iw}px;border-radius:${Math.round(w * iw * 0.075)}px;
       overflow:hidden;box-shadow:0 ${w * 0.02}px ${w * 0.06}px rgba(5,15,60,.45);border:${Math.max(6, Math.round(w * 0.012))}px solid #0b1430;background:#0b1430}
  .dev img{display:block;width:100%}
</style></head><body><div class="cap"><h1>${title}</h1><p>${sub}</p></div><div class="dev"><img src="data:image/png;base64,${fs.readFileSync(img).toString("base64")}"></div></body></html>`;
(async () => {
  const browser = await chromium.launch();
  for (const [name, w, h, dev, iw, top] of TARGETS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    for (const lang of ["de", "en", "zh"]) {
      const dir = path.join(OUT, name, lang); fs.mkdirSync(dir, { recursive: true });
      for (let i = 0; i < SCREENS.length; i++) {
        const [title, sub] = CAP[lang][i];
        const img = path.join(RAW, dev, lang, SCREENS[i] + ".png");
        await page.setContent(html(w, h, img, title, sub, iw, top), { waitUntil: "load" });
        await page.waitForTimeout(150);
        await page.screenshot({ path: path.join(dir, `${i + 1}.png`) });
      }
    }
    await ctx.close();
  }
  await browser.close();
  console.log("done");
})();
