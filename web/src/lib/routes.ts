import type { Key } from "../i18n";

/** Titelschlüssel je Adresse (Browser-Tab). Reine Tabelle, damit sie ohne Browser testbar ist. */
export const TITLES: [RegExp, Key][] = [
  [/^\/learn\/[^/]+\/?$/, "nav.today"],
  [/^\/learn\/[^/]+\/(courses|map|topic|practice|paths)/, "nav.courses"],
  [/^\/learn\/[^/]+\/diagnose/, "nav.test"],
  [/^\/learn\/[^/]+\/words/, "nav.words"],
  [/^\/learn\/[^/]+\/membership/, "membership.title"],
  [/^\/learn\/[^/]+\/me/, "nav.me"],
  [/^\/privacy/, "footer.privacy"],
  [/^\/imprint/, "footer.imprint"],
  [/^\/about/, "footer.about"],
  [/^\/login/, "login.title"],
  [/^\/forgot-password/, "account.forgot.title"],
  [/^\/reset-password/, "account.reset.title"],
  [/^\/verify-email/, "account.verify.title"],
  [/^\/parent/, "parent.center"],
];

export function titleKeyFor(pathname: string): Key | null {
  const hit = TITLES.find(([re]) => re.test(pathname));
  return hit ? hit[1] : null;
}

/** Seiten, die ohne Anmeldung erreichbar sein müssen (Impressum, Datenschutz, rechtliche Pflicht). */
export const PUBLIC_PATHS = ["/welcome", "/login", "/register", "/about", "/privacy", "/imprint", "/delete-account", "/forgot-password", "/reset-password", "/verify-email", "/auth/callback"] as const;

/** Pfad im Kinderbereich: erkennt die Kind-ID. */
export function childIdFromPath(pathname: string): string | null {
  const m = pathname.match(/^\/learn\/([^/]+)/);
  return m ? m[1] : null;
}
