// Systemtest M5: Registrieren, E-Mail bestätigen, Passwort vergessen, neues Passwort, Anmelden.
// Server mit MAIL_BACKEND=file MAIL_FILE_DIR=<dir> PUBLIC_URL=<BASE> starten, MAILDIR setzen.
import fs from "node:fs";
import { BASE, chromium, checker } from "./lib.mjs";
const { check, done } = checker();
const dir = process.env.MAILDIR || "/tmp/e2email";
const mails = () => (fs.existsSync(dir) ? fs.readdirSync(dir).sort().map((f) => fs.readFileSync(`${dir}/${f}`, "utf8")) : []);
const lastLink = (to) => [...mails()].reverse().find((m) => m.includes(`To: ${to}`))?.match(/https?:\/\/\S+/)?.[0];
const email = `acc${Date.now()}@example.de`;
const b = await chromium.launch();
const pg = await (await b.newContext()).newPage();

await pg.goto(`${BASE}/register`);
await pg.fill("#email", email);
await pg.fill("#pw", "start-pass-1");
await pg.locator("input[type=checkbox]").nth(0).check();
await pg.locator("input[type=checkbox]").nth(1).check();
await pg.click("button.primary.lg");
await pg.waitForURL(/setup-pin/);
check("Registrierung führt zur PIN-Einrichtung", true);
const vlink = lastLink(email);
check("Bestätigungsmail mit Link liegt vor", !!vlink && vlink.includes("/verify-email?token="));

const pg2 = await (await b.newContext()).newPage();
await pg2.goto(vlink);
await pg2.waitForSelector(".notice");
await pg2.waitForTimeout(500);
check("Bestätigungslink funktioniert", /confirmed|bestätigt|已确认/.test(await pg2.textContent(".notice")));
await pg2.goto(vlink);
await pg2.waitForTimeout(800);
check("zweiter Aufruf desselben Links wird abgelehnt", /invalid|ungültig|无效/.test(await pg2.textContent(".notice")));

await pg2.goto(`${BASE}/forgot-password`);
await pg2.fill("#email", email);
await pg2.click("button.primary.lg");
await pg2.waitForSelector(".notice");
check("Passwort-vergessen zeigt neutrale Meldung", true);
await pg2.waitForTimeout(500);
const rlink = lastLink(email);
check("Reset-Mail mit Link", !!rlink && rlink.includes("/reset-password?token="));
await pg2.goto(rlink);
await pg2.fill("#pw", "neues-pass-22");
await pg2.click("button.primary.lg");
await pg2.waitForSelector("a[href='/login']");
check("neues Passwort gespeichert", true);

await pg2.goto(`${BASE}/login`);
await pg2.fill("#email", email);
await pg2.fill("#pw", "start-pass-1");
await pg2.click("button.primary.lg");
await pg2.waitForSelector(".error");
check("altes Passwort wird abgelehnt", true);
await pg2.fill("#pw", "neues-pass-22");
await pg2.click("button.primary.lg");
await pg2.waitForURL(/setup-pin|\/$/);
check("Anmeldung mit neuem Passwort", !/login/.test(pg2.url()));

await pg2.goto(`${BASE}/forgot-password`);
check("Google-Knopf nur wenn eingerichtet (hier nicht)", (await pg2.$("text=Google")) === null);
await b.close();
done();
