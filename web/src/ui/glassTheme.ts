/**
 * Glasfarben (Glisse --lg-*) je Stufe und Stil. Reine Funktion, damit sie ohne Browser testbar ist.
 * Seiten setzen keine eigenen Glasfarben: alles kommt von hier über applyGlassTheme am Wurzelelement.
 */
export interface GlassTheme {
  scheme: "light" | "dark";      // Glisse liest data-theme
  vars: Record<string, string>;  // --lg-*
}

const DARK = new Set(["weltall", "sterne", "neon", "synth"]);

// Akzent je Stil: Füllung von Hauptknöpfen, Reglern und eingeschalteten Schaltern
const ACCENT: Record<string, string> = {
  insel: "#2463eb", meer: "#14708f", weltall: "#ffc83d",
  inseln: "#2ec4b6", sterne: "#ffc857", eis: "#3d7be0",
  neon: "#4de1ff", hell: "#1f5fe0", synth: "#ff2e97", tusche: "#b8321e",
};

export const NEUTRAL: GlassTheme = {
  scheme: "light",
  vars: { "--lg-fill": "#2463eb", "--lg-on": "#2bb673", "--lg-corner-shape": "squircle" },
};

export function glassTheme(stage: number | null | undefined, style: string | null | undefined): GlassTheme {
  if (!stage || !style || !(style in ACCENT)) return NEUTRAL;
  const dark = DARK.has(style);
  const vars: Record<string, string> = {
    "--lg-fill": ACCENT[style],
    "--lg-on": ACCENT[style],
    "--lg-foreground": dark ? "#ffffff" : stage === 1 ? "#14234a" : "#141b2e",
    "--lg-corner-shape": "squircle",
  };
  // Klasse 1 bis 3: dickeres, ruhigeres Glas, damit Text auf bunten Welten lesbar bleibt
  if (stage === 1) { vars["--lg-blur"] = "18px"; vars["--lg-glass-dispersion"] = "0.5"; }
  // Tusche: Reispapier statt Glas, keine Farbaufspaltung
  if (style === "tusche") {
    vars["--lg-glass"] = "rgb(250 246 238 / 0.62)";
    vars["--lg-glass-dispersion"] = "0";
    vars["--lg-rim-shine"] = "0.3";
    vars["--lg-foreground"] = "#1f1b17";
  }
  if (style === "synth") vars["--lg-glass-dispersion"] = "1.4";
  return { scheme: dark ? "dark" : "light", vars };
}

const ALL = ["--lg-fill", "--lg-on", "--lg-foreground", "--lg-corner-shape", "--lg-blur", "--lg-glass", "--lg-glass-dispersion", "--lg-rim-shine"];

export function applyGlassTheme(g: GlassTheme, root: HTMLElement = document.documentElement) {
  for (const k of ALL) root.style.removeProperty(k);
  for (const [k, v] of Object.entries(g.vars)) root.style.setProperty(k, v);
  root.setAttribute("data-theme", g.scheme);
}
