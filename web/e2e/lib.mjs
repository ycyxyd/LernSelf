import { createRequire } from "node:module";
export const { chromium } = createRequire(import.meta.url)("playwright");
export const BASE = process.env.BASE || "http://127.0.0.1:8091";
export const j = (m, p, b, h = {}) => fetch(BASE + p, { method: m, headers: { "content-type": "application/json", ...h }, body: b ? JSON.stringify(b) : undefined }).then((r) => r.json());
export async function newFamily(grade = 2) {
  const email = `e2e${Date.now()}${Math.floor(Math.random() * 1e4)}@example.de`;
  const fam = (await j("POST", "/api/auth/register", { email, password: "geheim-123", consent: true })).token;
  const par = (await j("POST", "/api/family/pin", { pin: "2468" }, { Authorization: `Bearer ${fam}` })).token;
  const child = await j("POST", "/api/family/children", { nickname: "Mia", avatar: 3, grade, subjects: ["math"] }, { Authorization: `Bearer ${par}` });
  return { fam, par, cid: child.id };
}
export function checker() {
  let ok = true;
  return { check(n, c) { console.log(c ? "ok  " : "FAIL", n); if (!c) ok = false; }, done() { process.exit(ok ? 0 : 1); } };
}
export const LAUNCH = { args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] };
