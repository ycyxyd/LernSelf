// Systemtest Lernwelt: je Stufe erscheint die 3D-Welt, Stilwechsel wird gespeichert, Aufgabe öffnet die Übung, Listenansicht schaltet um.
import { BASE, LAUNCH, chromium, checker, j, newFamily } from "./lib.mjs";
const { check, done } = checker();
const b = await chromium.launch(LAUNCH);

for (const [grade, stage, next] of [[2, 1, "meer"], [5, 2, "sterne"], [8, 3, "hell"]]) {
  const { fam, cid } = await newFamily(grade);
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on("pageerror", (e) => errs.push(e.message));
  await pg.addInitScript((t) => localStorage.setItem("ls.family", t), fam);
  await pg.goto(`${BASE}/learn/${cid}`);
  const ok = await pg.waitForSelector(`.world.s${stage} [data-testid="world-canvas"]`, { timeout: 10000 }).then(() => true, () => false);
  check(`Stufe ${stage}: Lernwelt erscheint`, ok);
  await pg.waitForTimeout(1500);
  check(`Stufe ${stage}: kein zweiter 3D-Hintergrund`, (await pg.$('[data-testid="backdrop3d"]')) === null);
  check(`Stufe ${stage}: Figur spricht`, ((await pg.textContent(stage === 1 ? ".world .bubble" : ".world .coach p")) || "").length > 5);
  await pg.locator(".world").getByText({ meer: "Meer", sterne: "Sternenreise", hell: "Hell" }[next], { exact: true }).first().click();
  await pg.waitForTimeout(800);
  const me = await j("GET", `/api/children/${cid}/home`, null, { Authorization: `Bearer ${fam}` });
  check(`Stufe ${stage}: Stil gespeichert`, me.child.theme?.style === next);
  const go = await pg.$(stage === 1 ? ".world .row .btn.gold" : stage === 2 ? ".world .btn.gold" : ".world .panel .btn:not(.ghost)");
  if (go) {
    await go.click();
    await pg.waitForURL(/\/(practice|topic)\//, { timeout: 8000 }).catch(() => {});
    check(`Stufe ${stage}: Aufgabe öffnet sich`, /\/(practice|topic)\//.test(pg.url()));
  } else check(`Stufe ${stage}: Knopf zur Aufgabe`, false);
  await pg.goto(`${BASE}/learn/${cid}`);
  await pg.waitForSelector(".world");
  await pg.click(".world button.list");
  check(`Stufe ${stage}: Listenansicht`, await pg.waitForSelector("main.page h1", { timeout: 5000 }).then(() => true, () => false));
  check(`Stufe ${stage}: keine Fehler auf der Seite`, errs.length === 0);
  if (errs.length) console.log(errs);
  await ctx.close();
}
await b.close();
done();
