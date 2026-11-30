// Systemtest M4: Direktlinks, Neuladen, Zurück, 404, öffentliche Seiten ohne Anmeldung.
import { BASE, chromium, checker, newFamily } from "./lib.mjs";
const { check, done } = checker();
const { fam, cid } = await newFamily(5);
const b = await chromium.launch();

// ohne Anmeldung
let ctx = await b.newContext();
let pg = await ctx.newPage();
for (const [path, word] of [["/imprint", /Impressum|Imprint|版本说明|法律/i], ["/privacy", /Datenschutz|Privacy|隐私/i]]) {
  const r = await pg.goto(BASE + path);
  check(`${path} ohne Anmeldung erreichbar`, r.status() === 200 && !/\/welcome/.test(pg.url()));
  await pg.waitForSelector("main, h1");
  check(`${path} hat Inhalt`, word.test(await pg.textContent("body")));
}
await pg.goto(`${BASE}/learn/${cid}`);
await pg.waitForURL(/\/welcome/);
check("Kinderbereich ohne Anmeldung leitet auf Willkommen", /\/welcome/.test(pg.url()));
await pg.goto(`${BASE}/gibtsnicht`);
check("unbekannte Adresse zeigt 404-Seite", (await pg.$("a.btn.primary")) !== null);

// angemeldet
ctx = await b.newContext();
pg = await ctx.newPage();
await pg.addInitScript((t) => localStorage.setItem("ls.family", t), fam);
for (const [path, title] of [[`/learn/${cid}`, /./], [`/learn/${cid}/me`, /./], [`/learn/${cid}/courses`, /./], [`/learn/${cid}/words`, /./], [`/learn/${cid}/membership`, /./]]) {
  await pg.goto(BASE + path);
  await pg.waitForSelector("main");
  check(`Direktlink ${path.replace(cid, ":cid")}`, pg.url().includes(path) && title.test(await pg.title()) && (await pg.title()).includes("LernSelf"));
}
await pg.goto(`${BASE}/learn/${cid}`);
await pg.waitForSelector("main");
await pg.goto(`${BASE}/learn/${cid}/me`);
await pg.waitForSelector(".medals");
await pg.reload();
await pg.waitForSelector(".medals");
check("Neuladen bleibt auf der Seite", pg.url().endsWith(`/learn/${cid}/me`));
await pg.goBack();
await pg.waitForSelector("main");
check("Zurück führt zur Startseite des Kindes", pg.url().endsWith(`/learn/${cid}`));
const t1 = await pg.title();
await pg.goForward();
await pg.waitForSelector(".medals");
check("Seitentitel wechselt mit der Seite", t1 !== (await pg.title()));

await b.close();
done();
