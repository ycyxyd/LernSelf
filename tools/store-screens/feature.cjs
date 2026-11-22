const { chromium } = require("playwright"); const fs = require("fs");
const icon = fs.readFileSync(require("path").join(__dirname, "../../web/public/icons/icon-1024.png")).toString("base64");
const T = { de: ["LernSelf", "Selbstständig lernen<br>Klasse 1 bis 13"], en: ["LernSelf", "Learn on your own<br>School years 1 to 13"], zh: ["LernSelf", "自主学习<br>覆盖德国 1 到 13 年级"] };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1024, height: 500 } });
  for (const [lang, [name, tag]] of Object.entries(T)) {
    await p.setContent(`<!doctype html><meta charset="utf-8"><body style="margin:0;width:1024px;height:500px;display:flex;align-items:center;gap:56px;padding:0 90px;box-sizing:border-box;
      background:linear-gradient(160deg,#2d5be3,#1e44b8 65%,#16348f);font-family:Inter,'Noto Sans CJK SC',sans-serif;color:#fff">
      <img src="data:image/png;base64,${icon}" style="width:220px;height:220px;border-radius:48px;box-shadow:0 18px 50px rgba(5,15,60,.45)">
      <div><div style="font-size:84px;font-weight:800;letter-spacing:-.02em">${name}</div>
      <div style="font-size:34px;font-weight:500;color:#dbe4ff;margin-top:10px;line-height:1.25">${tag}</div></div></body>`);
    await p.waitForTimeout(150);
    fs.mkdirSync(process.argv[2] + "/play-feature", { recursive: true });
    await p.screenshot({ path: `${process.argv[2]}/play-feature/${lang}.png` });
  }
  await b.close(); console.log("feature ok");
})();
