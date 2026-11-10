import { Fragment, useSyncExternalStore, type ReactNode } from "react";
import { load, save } from "../lib/storage";
import { de } from "./de";
import { en } from "./en";
import { zh } from "./zh";

export type Lang = "de" | "en" | "zh";
export type Key = keyof typeof de;
export const LANGS: Lang[] = ["de", "en", "zh"];
export const LANG_NAMES: Record<Lang, string> = { de: "Deutsch", en: "English", zh: "中文" };
const LOCALES: Record<Lang, string> = { de: "de-DE", en: "en-GB", zh: "zh-CN" };
const DICTS: Record<Lang, Record<Key, string>> = { de, en, zh };

const K_LANG = "ls.lang";
const K_CHILD_LANGS = "ls.childLangs";

function detect(): Lang {
  const stored = load(K_LANG);
  if (stored && (LANGS as string[]).includes(stored)) return stored as Lang;
  try {
    for (const l of navigator.languages ?? [navigator.language]) {
      const short = l.toLowerCase().slice(0, 2);
      if ((LANGS as string[]).includes(short)) return short as Lang;
    }
  } catch {
    /* kein navigator */
  }
  return "de";
}

let base: Lang = detect();
let override: Lang | null = null;
const subs = new Set<() => void>();

function apply() {
  try {
    document.documentElement.lang = currentLang() === "zh" ? "zh-Hans" : currentLang();
  } catch {
    /* kein document */
  }
  subs.forEach((f) => f());
}

export function currentLang(): Lang {
  return override ?? base;
}

export function deviceLang(): Lang {
  return base;
}

/** Sprache dieses Geräts (Startseite, Elternbereich). */
export function setLang(l: Lang) {
  base = l;
  save(K_LANG, l);
  apply();
}

/** Im Kinderbereich gilt die Sprache aus dem Profil des Kindes. */
export function setOverride(l: Lang | null) {
  if (override === l) return;
  override = l;
  apply();
}

export function rememberChildLang(cid: string, l: string | undefined) {
  if (!l || !(LANGS as string[]).includes(l)) return;
  const map = childLangs();
  if (map[cid] === l) return;
  map[cid] = l as Lang;
  save(K_CHILD_LANGS, JSON.stringify(map));
}

export function childLangs(): Record<string, Lang> {
  try {
    return JSON.parse(load(K_CHILD_LANGS) || "{}") as Record<string, Lang>;
  } catch {
    return {};
  }
}

function subscribe(f: () => void) {
  subs.add(f);
  return () => subs.delete(f);
}

function fill(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Text in der aktuellen Sprache. Plural: „Einzahl||Mehrzahl“, gewählt über {n}. */
export function t(key: Key, vars?: Record<string, string | number>): string {
  const lang = currentLang();
  let text = DICTS[lang][key] ?? de[key] ?? key;
  if (text.includes("||")) {
    const [one, other] = text.split("||");
    const n = Number(vars?.n ?? 0);
    const form = new Intl.PluralRules(LOCALES[lang]).select(n);
    text = form === "one" ? one : other;
  }
  return fill(text, vars);
}

/** Wie t(), aber Platzhalter können React-Elemente sein (z. B. Links). */
export function rich(key: Key, parts: Record<string, ReactNode>, vars?: Record<string, string | number>): ReactNode {
  const text = t(key, vars);
  const out: ReactNode[] = [];
  let last = 0;
  text.replace(/\{(\w+)\}/g, (m, k: string, idx: number) => {
    out.push(text.slice(last, idx));
    out.push(k in parts ? <Fragment key={idx}>{parts[k]}</Fragment> : m);
    last = idx + m.length;
    return m;
  });
  out.push(text.slice(last));
  return <>{out}</>;
}

export function locale(): string {
  return LOCALES[currentLang()];
}

export function fmtDate(sec: number, opts: Intl.DateTimeFormatOptions = {}): string {
  return new Date(sec * 1000).toLocaleDateString(locale(), opts);
}

export function fmtDateTime(sec: number): string {
  return new Date(sec * 1000).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" });
}

/** Neu rendern, wenn sich die Sprache ändert. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, currentLang, currentLang);
}

apply();
