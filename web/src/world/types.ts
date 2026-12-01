// Gemeinsame Schnittstelle der drei Welten (Lerninsel, Expedition, Wissensnetz).
export interface WorldEls {
  root: HTMLElement;     // Hintergrund der Welt (Verlauf je Stil)
  bubble: HTMLElement;
  banner: HTMLElement;
  bannerTitle: HTMLElement;
  bannerText: HTMLElement;
}

export interface PlanStone {
  id: string;
  name: string;
  kind: "review" | "fix" | "new";
  href: string;
}

export interface WorldIO {
  els: WorldEls;
  style: string;
  /** Aufgaben von heute (höchstens 5), die erste ist die aktuelle. */
  plan: PlanStone[];
  goal: { done: number; total: number };
  /** Texte der Figur, schon in der Sprache des Kindes. */
  text: {
    hello: Record<string, string>;
    tickle: Record<string, string[]>;
    stone: (s: PlanStone) => string;
    chest: (goal: { done: number; total: number }) => string;
    empty: string;
    right: string[];
    wrong: string[];
  };
  open: (href: string) => void;
  chestHref: string;
}

export interface WorldHandle {
  dispose(): void;
  setStyle(key: string): void;
  cheer(title: string, text: string): void;
  comfort(): void;
  say(html: string): void;
}

/** Expedition (Klasse 4 bis 6): Stationen sind Einheiten des Kurses. */
export interface Station {
  name: string;
  state: "done" | "current" | "locked";
  prog: string;
  href: string;
}
export interface Stage2IO {
  els: { root: HTMLElement; coach: HTMLElement; coachHead: HTMLElement; coachText: HTMLElement; toast: HTMLElement; toastTitle: HTMLElement; toastText: HTMLElement; labels: HTMLElement };
  style: string;
  units: Station[];
  open: (href: string) => void;
  text: {
    coach: string;
    tip: string;
    hello: Record<string, string>;
    empty: string;
    locked: (name: string) => string;
    done: (name: string) => string;
    current: (name: string) => string;
    right: string[];
    wrong: string[];
  };
}

/** Wissensnetz (Klasse 7 bis 13): Knoten sind Themen. */
export type NodeStatus = "mastered" | "current" | "review" | "locked";
export interface NetNode {
  id: string;
  name: string;
  grade: number;
  status: NodeStatus;
  mastery: number;
  href: string;
}
export interface Stage3IO {
  els: { root: HTMLElement; labels: HTMLElement; tip: HTMLElement; tutor: HTMLElement; tutorHead: HTMLElement; tutorText: HTMLElement; toast: HTMLElement; toastSmall: HTMLElement; toastTitle: HTMLElement };
  style: string;
  nodes: NetNode[];
  edges: [string, string][];
  onSelect: (n: NetNode) => void;
  text: {
    tutor: string;
    hint: string;
    status: Record<NodeStatus, string>;
    grade: (g: number) => string;
    mastered: (name: string, pct: number) => string;
    review: (name: string) => string;
    current: (name: string) => string;
    open: (name: string, pre: string[]) => string;
    empty: string;
    right: string[];
    wrong: string[];
  };
}
