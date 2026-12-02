import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { applyTheme, rememberChildTheme, STYLES, type Stage } from "../lib/theme";
import type { Home, MapTopic, Rewards, SubjectMap } from "../lib/types";
import { greeting, todayLabel } from "../components/ui";
import { t, useLang, type Key, type Lang } from "../i18n";
import type { NetNode, NodeStatus, PlanStone, Stage2IO, Stage3IO, Station, WorldHandle, WorldIO } from "./types";
import { setWorldActive } from "../lib/worldActive";
import { Glass, SegmentedControl } from "../ui";
import "./world.css";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const LISTVIEW = "ls.listView";
const pick = (keys: Key[]) => keys.map((k) => t(k));
const RIGHT: Key[] = ["world.right.1", "world.right.2", "world.right.3"];
const WRONG: Key[] = ["world.wrong.1", "world.wrong.2", "world.wrong.3"];
const mastered = (x: MapTopic) => x.stars >= 2;

export function worldAvailable(stage: number): boolean {
  return stage === 1 || stage === 2 || stage === 3;
}
export function listViewPreferred(): boolean {
  try { return localStorage.getItem(LISTVIEW) === "1"; } catch { return false; }
}
export function setListView(on: boolean) {
  try { localStorage.setItem(LISTVIEW, on ? "1" : "0"); } catch { /* ohne Speicher */ }
}

function planHref(cid: string, p: Home["plan"][number]) {
  return p.kind === "new" ? `/learn/${cid}/topic/${p.topic}` : `/learn/${cid}/practice/${p.topic}${p.kind === "review" ? "?ctx=review" : ""}`;
}

/** Karte des Hauptfachs laden: zuerst die eigene Klasse, sonst die nächstniedrigere mit Inhalt. */
async function loadMaps(cid: string, subject: string, grade: number, want: number): Promise<SubjectMap[]> {
  const out: SubjectMap[] = [];
  for (let g = grade, tries = 0; g >= 1 && tries < 8 && out.length < want; g--, tries++) {
    try {
      const m = await api.map(cid, subject, g);
      if (m.units.some((u) => u.topics.length)) out.unshift(m);
    } catch { /* Klasse ohne Inhalte */ }
  }
  return out;
}

/** Lange Einheitennamen kürzen: „五年级上册 第1单元 观察简单组合体“ wird zu „观察简单组合体“. */
export function shortUnit(name: string): string {
  const m = name.match(/第\s*\d+\s*单元\s*(.+)$/);
  return (m ? m[1] : name).trim();
}

function stations(cid: string, data: Home, map: SubjectMap | undefined): Station[] {
  if (!map) return [];
  const units = map.units.filter((u) => u.topics.length).slice(0, 6);
  const planTopic = data.plan[0]?.topic;
  let cur = units.findIndex((u) => u.topics.some((x) => x.id === planTopic));
  if (cur < 0) cur = units.findIndex((u) => !u.topics.every(mastered));
  const course = `/learn/${cid}/courses/${map.subject}/${map.grade}`;
  return units.map((u, i) => {
    const done = u.topics.filter(mastered).length;
    const all = done === u.topics.length;
    const state: Station["state"] = all && i !== cur ? "done" : i === cur ? "current" : "locked";
    const href = i === cur && data.plan[0] && u.topics.some((x) => x.id === planTopic) ? planHref(cid, data.plan[0]) : course;
    return { name: shortUnit(u.unit), state, prog: `${done}/${u.topics.length}`, href };
  });
}

function network(cid: string, data: Home, maps: SubjectMap[]): { nodes: NetNode[]; edges: [string, string][] } {
  const nodes: NetNode[] = [], edges: [string, string][] = [];
  const planTopic = data.plan[0]?.topic;
  for (const m of maps) {
    let n = 0;
    for (const u of m.units) {
      let prev: string | null = null;
      for (const x of u.topics) {
        if (n >= 7) break;
        const status: NodeStatus = mastered(x) ? "mastered" : x.p !== null && x.p !== undefined ? "review" : "locked";
        nodes.push({ id: x.id, name: x.name, grade: m.grade, status, mastery: x.p != null ? Math.round(x.p * 100) : 0, href: `/learn/${cid}/practice/${x.id}` });
        if (prev) edges.push([prev, x.id]);
        prev = x.id; n++;
      }
    }
  }
  const cur = nodes.find((x) => x.id === planTopic) ?? nodes.find((x) => x.status !== "mastered");
  if (cur) cur.status = "current";
  return { nodes, edges };
}

export function WorldHome(props: { cid: string; data: Home; onList: () => void }) {
  const lang = useLang();
  // erst zeigen, wenn die Sprache des Kindes gilt (sonst lädt die Welt Texte und Inhalte in der Gerätesprache)
  const childLang = (props.data.child.lang as Lang | undefined) || lang;
  if (lang !== childLang) return null;
  return <World {...props} lang={lang} />;
}

function World({ cid, data, onList, lang }: { cid: string; data: Home; onList: () => void; lang: Lang }) {
  const nav = useNavigate();
  const theme = data.child.theme!;
  const stage = theme.stage as Stage;
  const [style, setStyle] = useState(theme.style);
  const [rw, setRw] = useState<Rewards | null>(null);
  const [maps, setMaps] = useState<SubjectMap[] | null>(stage === 1 ? [] : null);
  const [sel, setSel] = useState<NetNode | null>(null);
  const [failed, setFailed] = useState(false);
  const refs = {
    root: useRef<HTMLDivElement>(null), canvas: useRef<HTMLCanvasElement>(null), bubble: useRef<HTMLDivElement>(null),
    banner: useRef<HTMLDivElement>(null), title: useRef<HTMLHeadingElement>(null), text: useRef<HTMLParagraphElement>(null),
    labels: useRef<HTMLDivElement>(null), coach: useRef<HTMLDivElement>(null), coachHead: useRef<HTMLElement>(null), coachText: useRef<HTMLParagraphElement>(null),
    toast: useRef<HTMLDivElement>(null), toastTitle: useRef<HTMLHeadingElement>(null), toastText: useRef<HTMLParagraphElement>(null), tip: useRef<HTMLDivElement>(null),
  };
  const handle = useRef<WorldHandle | null>(null);
  const styleRef = useRef(style);
  styleRef.current = style;
  const subject = data.plan[0]?.subject ?? data.subjects[0]?.id ?? "math";

  useEffect(() => {
    let live = true;
    api.rewards(cid).then((r) => live && setRw(r)).catch(() => {});
    return () => { live = false; };
  }, [cid]);

  useEffect(() => {
    if (stage === 1) return;
    let live = true;
    loadMaps(cid, subject, data.child.grade, stage === 2 ? 1 : 3).then((m) => live && setMaps(m));
    return () => { live = false; };
  }, [cid, stage, subject, data.child.grade, lang]);

  const plan: PlanStone[] = useMemo(
    () => data.plan.slice(0, 5).map((p) => ({ id: p.topic, name: p.name, kind: p.kind, href: planHref(cid, p) })),
    [data.plan, cid],
  );
  const units = useMemo(() => (stage === 2 && maps ? stations(cid, data, maps[maps.length - 1]) : []), [stage, maps, data, cid]);
  const net = useMemo(() => (stage === 3 && maps ? network(cid, data, maps) : { nodes: [], edges: [] }), [stage, maps, data, cid]);
  const dataKey = plan.map((p) => p.id).join("|") + `|${data.todayCount}|${data.dailyGoal}|${maps ? maps.length : -1}`;

  useEffect(() => {
    const r = refs;
    const canvas = r.canvas.current, root = r.root.current;
    if (!canvas || !root || !maps) return;
    let dead = false;
    let job: Promise<WorldHandle>;
    if (stage === 1) {
      const goal = { done: data.todayCount, total: Math.max(1, data.dailyGoal) };
      const io: WorldIO = {
        els: { root, bubble: r.bubble.current!, banner: r.banner.current!, bannerTitle: r.title.current!, bannerText: r.text.current! },
        style: styleRef.current, plan, goal, chestHref: `/learn/${cid}/me`, open: (href) => nav(href),
        text: {
          hello: { insel: t("world.hello.insel"), meer: t("world.hello.meer"), weltall: t("world.hello.weltall") },
          tickle: {
            insel: pick(["world.tickle.insel.1", "world.tickle.insel.2", "world.tickle.insel.3"]),
            meer: pick(["world.tickle.meer.1", "world.tickle.meer.2", "world.tickle.meer.3"]),
            weltall: pick(["world.tickle.weltall.1", "world.tickle.weltall.2", "world.tickle.weltall.3"]),
          },
          stone: (s) => t("world.stone", { n: plan.indexOf(s) + 1, name: esc(s.name) }),
          chest: (g) => (g.done >= g.total ? t("world.chestOpen") : t("world.chest", { left: t("world.left", { n: g.total - g.done }) })),
          empty: t("world.empty"), right: pick(RIGHT), wrong: pick(WRONG),
        },
      };
      job = import("./lerninsel").then((m) => m.mountLerninsel(canvas, io));
    } else if (stage === 2) {
      const cur = units.find((u) => u.state === "current");
      const left = cur ? (() => { const [d, n] = cur.prog.split("/").map(Number); return t("world.s2.left", { n: Math.max(0, n - d) }); })() : "";
      const unit = esc(cur?.name ?? "");
      const io: Stage2IO = {
        els: { root, coach: r.coach.current!, coachHead: r.coachHead.current!, coachText: r.coachText.current!, toast: r.toast.current!, toastTitle: r.toastTitle.current!, toastText: r.toastText.current!, labels: r.labels.current! },
        style: styleRef.current, units, open: (href) => nav(href),
        text: {
          coach: t("world.s2.coach"), tip: t("world.s2.tip"),
          hello: { inseln: t("world.s2.hello.inseln", { unit, left }), sterne: t("world.s2.hello.sterne", { unit, left }), eis: t("world.s2.hello.eis", { unit, left }) },
          empty: t("world.s2.empty"),
          locked: (name) => t("world.s2.locked", { name: esc(name), unit }),
          done: (name) => t("world.s2.done", { name: esc(name) }),
          current: (name) => t("world.s2.current", { name: esc(name) }),
          right: pick(RIGHT), wrong: pick(WRONG),
        },
      };
      job = import("./expedition").then((m) => m.mountExpedition(canvas, io));
    } else {
      const io: Stage3IO = {
        els: { root, labels: r.labels.current!, tip: r.tip.current!, tutor: r.coach.current!, tutorHead: r.coachHead.current!, tutorText: r.coachText.current!, toast: r.toast.current!, toastSmall: r.toastText.current!, toastTitle: r.toastTitle.current! },
        style: styleRef.current, nodes: net.nodes, edges: net.edges, onSelect: (n) => setSel(n),
        text: {
          tutor: t("world.s3.tutor"), hint: t("world.s3.hint"),
          status: { mastered: t("world.s3.mastered"), current: t("world.s3.current"), review: t("world.s3.review"), locked: t("world.s3.locked") },
          grade: (g) => t("world.s3.grade", { n: g }),
          mastered: (name, pct) => t("world.s3.saysMastered", { name: esc(name), pct }),
          review: (name) => t("world.s3.saysReview", { name: esc(name) }),
          current: (name) => t("world.s3.saysCurrent", { name: esc(name) }),
          open: (name, pre) => (pre.length ? t("world.s3.saysOpen", { name: esc(name), pre: pre.map(esc).join(", ") }) : t("world.s3.saysOpenNoPre", { name: esc(name) })),
          empty: t("world.s3.empty"), right: pick(RIGHT), wrong: pick(WRONG),
        },
      };
      job = import("./wissensnetz").then((m) => m.mountWissensnetz(canvas, io));
    }
    job.then((h) => {
      if (dead) { h.dispose(); return; }
      handle.current = h;
    }).catch(() => setFailed(true));
    return () => { dead = true; handle.current?.dispose(); handle.current = null; };
  }, [stage, dataKey, cid, lang]);

  useEffect(() => { if (failed) onList(); }, [failed]);
  useEffect(() => { setWorldActive(true); return () => setWorldActive(false); }, []);

  async function choose(k: string) {
    setStyle(k);
    handle.current?.setStyle(k);
    try {
      const th = await api.setStyle(cid, k);
      rememberChildTheme(cid, th);
      applyTheme(th);
    } catch { /* Stil bleibt lokal */ }
  }

  const styles = STYLES[stage];
  const lp = rw?.levelProgress;
  const styleSwitch = (
    <div className="styles" role="radiogroup" aria-label={t("style.title")}>
      {styles.map((k) => (
        <button key={k} type="button" role="radio" aria-checked={k === style} onClick={() => choose(k)}>{t(`style.${k}` as Key)}</button>
      ))}
    </div>
  );
  const listBtn = <button type="button" className="btn ghost list" onClick={() => { setListView(true); onList(); }}>{t("world.list")}</button>;
  const name = data.child.nickname;
  const first = plan[0];

  return (
    <div className={`world s${stage}`} ref={refs.root} data-stage={stage} data-style={style}>
      <canvas ref={refs.canvas} className="world-canvas" data-testid="world-canvas" data-glisse-backdrop=""
        aria-label={t(stage === 1 ? "world.canvas" : stage === 2 ? "world.s2.canvas" : "world.s3.canvas")} />
      <div className="labels" ref={refs.labels} />

      {stage === 1 && (
        <>
          <div className="hud">
            <div className="hello"><small>{todayLabel()}</small>{t("greet.with", { greeting: greeting(), name })}</div>
            <div className="pill" aria-label={t("world.flowers")}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><g fill="#FF5A4E"><circle cx="12" cy="6" r="4.2" /><circle cx="18" cy="11" r="4.2" /><circle cx="15.5" cy="18" r="4.2" /><circle cx="8.5" cy="18" r="4.2" /><circle cx="6" cy="11" r="4.2" /></g><circle cx="12" cy="13" r="3.6" fill="#FFC83D" /></svg>
              <span>{rw?.flowers ?? "·"}</span>
            </div>
          </div>
          <div className="bubble" ref={refs.bubble} role="status" aria-live="polite" />
          <div className="banner" ref={refs.banner}><h2 ref={refs.title} /><p ref={refs.text} /></div>
          <div className="dock">
            {plan.length > 0 && (
              <div className="row" role="group" aria-label={t("world.stones")}>
                {plan.map((p, i) => (
                  <Link key={p.id} className={`btn ${i === 0 ? "gold" : "ok"}`} to={p.href} title={p.name}>
                    {i + 1} · {p.name.length > 18 ? p.name.slice(0, 17) + "…" : p.name}
                  </Link>
                ))}
              </div>
            )}
            <div className="row">{styleSwitch}{listBtn}</div>
          </div>
        </>
      )}

      {stage !== 1 && (
        <>
          <div className="hud">
            <div className={stage === 2 ? "player glass" : "rank glass"}>
              {stage === 2 && <div className="avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</div>}
              <div>
                <b className="who">{name} · {t("world.level", { n: lp?.level ?? rw?.level ?? 1 })}</b>
                <div className="xp">
                  <div className="xpbar" role="progressbar" aria-valuemin={0} aria-valuemax={lp?.span ?? 1} aria-valuenow={lp?.into ?? 0}>
                    <i style={{ width: `${lp ? Math.round((lp.into / Math.max(1, lp.span)) * 100) : 0}%` }} />
                  </div>
                  <span>{lp ? `${lp.into} / ${lp.span} XP` : "XP"}</span>
                </div>
              </div>
            </div>
            <div className="stats">
              <div className="stat glass">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 2 3 2-1-3 0-5 0-7z" fill="#FF7A45" /></svg>
                {data.streak} <span className="lbl">{t(stage === 2 ? "world.days" : "world.s3.streak")}</span>
              </div>
              <div className="stat glass">
                <svg viewBox="0 0 24 24" aria-hidden="true"><g fill="#FF5A4E"><circle cx="12" cy="6" r="4.2" /><circle cx="18" cy="11" r="4.2" /><circle cx="15.5" cy="18" r="4.2" /><circle cx="8.5" cy="18" r="4.2" /><circle cx="6" cy="11" r="4.2" /></g><circle cx="12" cy="13" r="3.6" fill="#FFC83D" /></svg>
                {rw?.flowers ?? "·"}
              </div>
            </div>
          </div>
          {stage === 3 && <div className="tip glass" ref={refs.tip}><b /><span /></div>}
          <div className="toast glass" ref={refs.toast}>
            {stage === 3 ? <><small ref={refs.toastText as React.RefObject<HTMLElement>} /><b ref={refs.toastTitle as React.RefObject<HTMLElement>} /></> : <><h2 ref={refs.toastTitle} /><p ref={refs.toastText} /></>}
          </div>
          <div className="dock">
            {stage === 2 ? (
              <Glass className="coach lg" ref={refs.coach} role="status" aria-live="polite" data-testid="coach-glass">
                <Teacher />
                <div><small ref={refs.coachHead} /><p ref={refs.coachText} /></div>
              </Glass>
            ) : (
              <div className="coach glass" ref={refs.coach} role="status" aria-live="polite">
                <div className="orb" aria-hidden="true" />
                <div><small ref={refs.coachHead} /><p ref={refs.coachText} /></div>
              </div>
            )}
            <div className={stage === 2 ? "side" : "panel glass"}>
              {stage === 2 ? (
                <SegmentedControl size="lg" aria-label={t("style.title")} value={style} onValueChange={choose}
                  items={styles.map((k) => ({ value: k, label: t(`style.${k}` as Key) }))} />
              ) : styleSwitch}
              {stage === 3 && sel && (
                <>
                  <div className="top"><h2>{sel.name}</h2><span className={`chip ${sel.status}`}>{t(`world.s3.${sel.status}` as Key)}</span></div>
                  <div className="mrow"><span>{t("world.s3.grade", { n: sel.grade })}</span><div className="bar"><i style={{ width: `${sel.mastery}%` }} /></div><span>{sel.mastery} %</span></div>
                </>
              )}
              <div className="actions">
                {stage === 3 && sel ? (
                  <>
                    <Link className="btn" to={sel.href}>{t("world.s3.practice")}</Link>
                    <Link className="btn ghost" to={`/learn/${cid}/topic/${sel.id}`}>{t("world.s3.ask")}</Link>
                  </>
                ) : first ? (
                  <Link className="btn gold" to={first.href}>{t("world.go")}</Link>
                ) : null}
                {listBtn}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Teacher() {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="22" r="14" fill="#6A3F26" />
      <path d="M14 120 C16 92 34 80 60 79 C86 80 104 92 106 120z" fill="#2E8C7A" /><path d="M48 80 L60 100 L72 80z" fill="#FFF7EC" />
      <ellipse cx="60" cy="54" rx="27" ry="30" fill="#F7D2B4" />
      <path d="M33 56 C30 26 48 20 60 20 C76 20 92 30 88 56 C84 42 76 36 66 35 C58 43 44 45 36 46 Z" fill="#6A3F26" />
      <path d="M33 52 C27 74 31 86 38 92 C39 78 37 66 38 56z M87 52 C93 74 89 86 82 92 C81 78 83 66 82 56z" fill="#6A3F26" />
      <circle cx="49" cy="57" r="8" fill="none" stroke="#1F2E55" strokeWidth="2.4" /><circle cx="71" cy="57" r="8" fill="none" stroke="#1F2E55" strokeWidth="2.4" /><path d="M57 57h6" stroke="#1F2E55" strokeWidth="2.4" />
      <circle cx="49" cy="58" r="2.6" fill="#1F2E55" /><circle cx="71" cy="58" r="2.6" fill="#1F2E55" />
      <path d="M51 71 Q60 78 69 71" fill="none" stroke="#9A3B2E" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
