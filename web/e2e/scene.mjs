// Systemtest M3: 3D-Hintergrund lädt normal, steht bei "Bewegung reduzieren" still; Szenen auch ausserhalb des Kinderbereichs; Belohnung nach Antwort.
import { BASE, LAUNCH, chromium, checker, newFamily } from "./lib.mjs";
const { check, done } = checker();
const { fam, cid } = await newFamily(2);
const b = await chromium.launch(LAUNCH);

async function page(reducedMotion) {
  const ctx = await b.newContext({ reducedMotion: reducedMotion ? "reduce" : "no-preference" });
  const pg = await ctx.newPage();
  await pg.addInitScript((t) => localStorage.setItem("ls.family", t), fam);
  return pg;
}

let pg = await page(false);
await pg.goto(`${BASE}/learn/${cid}/me`);
await pg.waitForFunction(() => document.documentElement.dataset.stage);
const has3d = await pg.waitForSelector('[data-testid="backdrop3d"]', { timeout: 8000 }).then(() => true, () => false);
check("3D-Hintergrund erscheint", has3d);
check("Szene läuft", has3d && (await pg.getAttribute('[data-testid="backdrop3d"]', "data-animate")) === "1");
await pg.goto(`${BASE}/welcome`);
check("Startszene auf der Willkommensseite", await pg.waitForSelector('[data-testid="backdrop3d"]', { timeout: 8000 }).then(() => true, () => false));
await pg.goto(`${BASE}/`);
check("Startszene auf der Profilauswahl", await pg.waitForSelector('[data-testid="backdrop3d"]', { timeout: 8000 }).then(() => true, () => false));

pg = await page(true);
await pg.goto(`${BASE}/learn/${cid}/me`);
await pg.waitForFunction(() => document.documentElement.dataset.stage);
await pg.waitForTimeout(1500);
check("Standbild bei Bewegung reduzieren", (await pg.$('[data-testid="backdrop3d"][data-animate="0"]')) !== null);

// Belohnung nach einer Antwort
pg = await page(true);
const home = await fetch(`${BASE}/api/children/${cid}/home`, { headers: { Authorization: `Bearer ${fam}` } }).then((r) => r.json());
await pg.goto(`${BASE}/learn/${cid}/practice/${home.plan[0].topic}`);
const first = await pg.waitForSelector("[role=radio], textarea, input[type=text], input[inputmode]", { timeout: 8000 }).catch(() => null);
if (first) {
  const radio = await pg.$("[role=radio]");
  if (radio) { await radio.click(); await pg.click("button.primary.lg"); }
  else { await first.fill("1"); await pg.click("button.primary.lg"); }
  const got = await pg.waitForSelector(".reward", { timeout: 8000 }).then(() => true, () => false);
  check("Belohnungsanzeige nach Antwort", got);
  if (got) check("Anzeige nennt XP", /XP/.test(await pg.textContent(".reward")));
} else check("Aufgabe geladen", false);

await pg.goto(`${BASE}/learn/${cid}/me`);
await pg.waitForSelector(".medals");
check("Medaillenliste zeigt 6 Einträge", (await pg.$$(".medals li")).length === 6);
check("noch keine Medaille erreicht", (await pg.$$(".medals li.earned")).length === 0);

await b.close();
done();
