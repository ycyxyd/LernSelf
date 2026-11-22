// Rohe Screenshots für die Store-Einträge: je Sprache Handy (430x932 @3) und Tablet (1032x1376 @2)
const { chromium } = require("playwright");
const fs = require("fs"); const path = require("path");
const B = "http://localhost:8090";
const seed = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const OUT = process.argv[3];
const problems = [];

async function get(p, token) {
  const r = await fetch(B + p, { headers: { Authorization: "Bearer " + token } });
  return r.json();
}

(async () => {
  // Eltern-Sitzung ist kurzlebig: vor jedem Lauf neu holen
  const ps = await fetch(B + "/api/family/parent-session", { method: "POST", headers: { Authorization: "Bearer " + seed.family, "Content-Type": "application/json" }, body: JSON.stringify({ pin: "2580" }) });
  seed.parent = (await ps.json()).token;
  const browser = await chromium.launch();
  for (const [device, vp, dsf] of [["phone", { width: 430, height: 932 }, 3], ["tablet", { width: 1032, height: 1376 }, 2]]) {
    for (const lang of ["de", "en", "zh"]) {
      const cid = seed.children[lang];
      const pid = seed.children[lang + "_path"];
      const home = await get(`/api/children/${cid}/home`, seed.family);
      const tid = home.plan[0].topic;
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: dsf, locale: lang === "zh" ? "zh-CN" : lang === "en" ? "en-GB" : "de-DE" });
      await ctx.addInitScript(([fam, par, lang, cid]) => {
        localStorage.setItem("ls.family", fam);
        localStorage.setItem("ls.parent", `${par}|${Date.now() + 600000}`);
        localStorage.setItem("ls.lang", lang);
        localStorage.setItem("ls.child", cid);
      }, [seed.family, seed.parent, lang, cid]);
      const page = await ctx.newPage();
      page.on("pageerror", (e) => problems.push(`${lang} pageerror ${e.message}`));
      const dir = path.join(OUT, device, lang); fs.mkdirSync(dir, { recursive: true });
      const shot = async (name) => {
        await page.waitForTimeout(500);
        if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) problems.push(`overflow ${device} ${lang} ${name}`);
        await page.screenshot({ path: path.join(dir, name + ".png") });
      };
      // 1 Startseite
      await page.goto(`${B}/learn/${cid}`); await page.locator("h1").first().waitFor(); await shot("1-home");
      // 2 Lernpfad
      await page.goto(`${B}/learn/${cid}/paths/${pid}`); await page.locator("h1").first().waitFor(); await shot("2-path");
      // 3 Üben: eine Aufgabe falsch beantworten, damit Rückmeldung und Erklärung zu sehen sind
      await page.goto(`${B}/learn/${cid}/practice/${tid}`);
      const card = page.locator(".qcard").first(); await card.waitFor();
      await shot("3-practice");
      const type = await card.getAttribute("data-qtype");
      if (type === "choice") await card.locator(".choices button").nth(1).click(); else await card.locator("input").first().fill("6");
      await page.locator("button.primary").last().click();
      await page.waitForTimeout(700); await shot("4-feedback");
      // 5 KI-Tutor auf der Themenseite
      await page.goto(`${B}/learn/${cid}/topic/${tid}`); await page.locator("h1").first().waitFor();
      const tutorBtn = page.locator(".tutor-fab").first();
      if (await tutorBtn.isVisible().catch(() => false)) {
        await tutorBtn.click(); await page.waitForTimeout(400);
        const input = page.locator("#tutor-in");
        if (await input.isVisible().catch(() => false)) {
          const ask = { de: "Wie finde ich Vielfache von 4?", en: "How do I find multiples of 4?", zh: "怎么找 4 的倍数？" }[lang];
          await input.fill(ask); await input.press("Enter"); await page.waitForTimeout(2500);
        }
        await shot("5-tutor");
      } else problems.push(`${lang} no tutor button`);
      // 6 Vokabeln
      await page.goto(`${B}/learn/${cid}/words`); await page.locator("h1").first().waitFor();
      await page.locator("a.btn.primary").first().click(); await page.waitForTimeout(900); await shot("6-words");
      // 7 Elternbereich
      await page.goto(`${B}/parent/child/${cid}`); await page.locator("h1").first().waitFor(); await shot("7-parent");
      await ctx.close();
    }
  }
  await browser.close();
  console.log(problems.length ? problems.join("\n") : "no problems");
})();
