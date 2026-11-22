import { Check, Clock, Lightbulb, Volume2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChildShell, ErrorBox, Footer, Loading, Mastery, TopBar, useLoad } from "../components/ui";
import { t } from "../i18n";
import { ApiError, api } from "../lib/api";
import { canSpeak, speak } from "../lib/speech";
import type { VocabItem, VocabResult, VocabWord } from "../lib/types";

const RANK: Record<VocabResult, number> = { again: 0, hard: 1, good: 2 };
const worst = (a: VocabResult, b: VocabResult): VocabResult => (RANK[a] <= RANK[b] ? a : b);

let VOICE = "en-GB";

function SpeakButton({ text, size = 44, label }: { text: string; size?: number; label?: string }) {
  const ok = canSpeak();
  label = label ?? t("words.speak");
  return (
    <button
      type="button"
      className="btn icon round"
      style={{ width: size, minWidth: size, minHeight: size, color: "var(--accent)" }}
      onClick={() => speak(text, VOICE)}
      disabled={!ok}
      aria-label={label}
      title={ok ? label : t("words.noSpeech")}
    >
      <Volume2 size={20} strokeWidth={1.8} aria-hidden="true" />
    </button>
  );
}

function Senses({ w, big }: { w: VocabWord; big?: boolean }) {
  return (
    <div className="stack tight">
      {w.senses.map((s, i) => (
        <div key={i} className={big ? "sense" : ""}>
          {s.pos && <span className="pos" style={big ? undefined : { color: "var(--text-4)", marginRight: 6 }}>{s.pos}</span>}
          {s.text}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Übersicht

export function Words() {
  const { cid = "" } = useParams();
  const { data, error, loading, reload } = useLoad(() => api.vocab(cid), [cid]);
  const timeUp = !!data && data.dailyMinutes > 0 && data.minutesToday >= data.dailyMinutes;
  const left = data ? data.today.newLeft + data.today.dueLeft : 0;
  const minutes = data ? Math.max(1, Math.round(data.today.newLeft * 0.8 + data.today.dueLeft * 0.3)) : 0;
  if (data?.book?.voice) VOICE = data.book.voice;

  return (
    <ChildShell cid={cid}>
      <main className="page">
        <div className="page-head">
          <h1>{t("words.title")}</h1>
          {data?.book && <span className="soft small">{data.book.name} · {data.book.level}</span>}
        </div>
        {loading && !data && <Loading />}
        {!!error && <ErrorBox error={error} onRetry={reload} />}
        {data && !data.available && <div className="card soft">{t("words.noPack")}</div>}
        {data?.book && (
          <>
            <section className="card stack loose" aria-label={t("words.today")}>
              <div className="section-title">
                <h2>{t("words.today")}</h2>
                <span className="small soft">{t("words.perDay", { n: data.dailyNew })}</span>
              </div>
              <div className="grid stats3">
                <div className="stat">
                  <b>{data.today.newLeft}</b>
                  <span>{t("words.newLeft")}</span>
                </div>
                <div className="stat">
                  <b>{data.today.dueLeft}</b>
                  <span>{t("words.dueLeft")}</span>
                </div>
                <div className="stat">
                  <b>{data.today.newDone + data.today.reviewedToday}</b>
                  <span>{t("words.doneToday")}</span>
                </div>
              </div>
              {timeUp ? (
                <div className="notice info">
                  <Clock size={18} aria-hidden="true" />
                  <div>{t("home.timeUp")}</div>
                </div>
              ) : left ? (
                <Link className="btn primary lg block" to={`/learn/${cid}/words/session`}>
                  {t("words.start", { n: minutes })}
                </Link>
              ) : (
                <div className="notice good">
                  <Check size={18} aria-hidden="true" />
                  <div>{t("words.allDone")}</div>
                </div>
              )}
            </section>

            <section className="card stack" aria-label={data.book.name}>
              <div className="section-title">
                <h2>{data.book.name}</h2>
                <span className="small soft">
                  {data.totals.inBook} / {data.book.count}
                </span>
              </div>
              <div className="bar">
                <i style={{ width: `${(data.totals.inBook / Math.max(1, data.book.count)) * 100}%` }} />
              </div>
              <p className="xsmall muted">{t("words.bookNote", { desc: data.book.description })}</p>
            </section>

            <div className="grid stats3">
              <Link className="card stat" to={`/learn/${cid}/words/list/learned`} style={{ color: "inherit" }}>
                <b>{data.totals.learned}</b>
                <span>{t("words.learned")}</span>
              </Link>
              <Link className="card stat" to={`/learn/${cid}/words/list/mastered`} style={{ color: "inherit" }}>
                <b>{data.totals.mastered}</b>
                <span>{t("words.mastered")}</span>
              </Link>
              <Link className="card stat" to={`/learn/${cid}/words/list/wrong`} style={{ color: "inherit" }}>
                <b>{data.totals.wrong}</b>
                <span>{t("words.wrong")}</span>
              </Link>
            </div>

            {data.recentWrong.length > 0 && (
              <section className="stack" aria-label={t("words.recent")}>
                <div className="section-title">
                  <h2>{t("words.recent")}</h2>
                  <Link className="small" to={`/learn/${cid}/words/list/wrong`}>
                    {t("common.all")}
                  </Link>
                </div>
                <div className="card flush">
                  <div className="rows">
                    {data.recentWrong.slice(0, 5).map((w) => (
                      <div key={w.id} className="r">
                        <div className="grow">
                          <div>
                            <b>{w.word}</b> <span className="small muted">/{w.phonetic}/</span>
                          </div>
                          <div className="small soft">{w.gloss}</div>
                        </div>
                        <SpeakButton text={w.word} size={40} label={t("words.readAloud", { word: w.word })} />
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}
            <p className="xsmall muted">{t("words.footnote")}</p>
          </>
        )}
      </main>
      <Footer />
    </ChildShell>
  );
}

// ---------------------------------------------------------------- Eine Runde

interface QueueItem extends VocabItem {
  requeue?: boolean;
}

interface Outcome {
  word: VocabWord;
  kind: "new" | "review";
  result: VocabResult;
}

export function WordSession() {
  const { cid = "" } = useParams();
  const nav = useNavigate();
  const [queue, setQueue] = useState<QueueItem[] | null>(null);
  const [counts, setCounts] = useState({ newCount: 0, reviewCount: 0 });
  const [i, setI] = useState(0);
  const [ti, setT] = useState(0);
  const [acc, setAcc] = useState<VocabResult>("good");
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [err, setErr] = useState<unknown>(null);
  const [timeUp, setTimeUp] = useState("");
  const posted = useRef(new Set<string>());

  useEffect(() => {
    let alive = true;
    api
      .vocabSession(cid)
      .then((s) => {
        if (!alive) return;
        if (s.book?.voice) VOICE = s.book.voice;
        setQueue(s.items);
        setCounts({ newCount: s.newCount, reviewCount: s.reviewCount });
      })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof ApiError && e.status === 423) setTimeUp(e.message);
        else setErr(e);
      });
    return () => {
      alive = false;
    };
  }, [cid]);

  const item = queue && i < queue.length ? queue[i] : null;
  const task = item ? item.tasks[ti] : null;

  const finishTask = useCallback(
    (r: VocabResult) => {
      if (!queue || !item) return;
      const combined = worst(acc, r);
      if (ti + 1 < item.tasks.length) {
        setAcc(combined);
        setT(ti + 1);
        return;
      }
      if (!item.requeue && !posted.current.has(item.word.id)) {
        posted.current.add(item.word.id);
        setOutcomes((o) => [...o, { word: item.word, kind: item.kind, result: combined }]);
        api
          .vocabReview(cid, { wordId: item.word.id, result: combined, mode: item.tasks[item.tasks.length - 1], kind: item.kind })
          .catch((e) => {
            if (e instanceof ApiError && e.status === 423) setTimeUp(e.message);
          });
        if (combined === "again") {
          // falsche Wörter am Ende der Runde noch einmal (ohne Wertung)
          setQueue((q) => [...(q ?? []), { ...item, requeue: true, tasks: item.choices ? ["card", "choice"] : ["card", "spell"] }]);
        }
      }
      setAcc("good");
      setT(0);
      setI(i + 1);
    },
    [queue, item, acc, ti, i, cid],
  );

  const total = queue ? queue.filter((q) => !q.requeue).length : 0;
  const doneCount = outcomes.length;

  if (timeUp)
    return (
      <>
        <TopBar title={t("session.title")} back={`/learn/${cid}/words`} />
        <main className="page narrow">
          <div className="notice info">
            <Clock size={18} aria-hidden="true" />
            <div>{timeUp}</div>
          </div>
          <Link className="btn primary lg block" to={`/learn/${cid}`}>
            {t("sum.backToday")}
          </Link>
        </main>
      </>
    );

  return (
    <div className="no-tabs" style={{ display: "flex", flexDirection: "column", minHeight: "100dvh" }}>
      <TopBar title={t("session.title")} back={`/learn/${cid}/words`} right={queue && item ? `${Math.min(doneCount + 1, total)} / ${total}` : undefined} />
      <main className="page narrow with-bar">
        {!!err && <ErrorBox error={err} />}
        {!queue && !err && <Loading text={t("session.loading")} />}
        {queue && queue.length === 0 && (
          <div className="card stack">
            <p>{t("session.none")}</p>
            <button className="btn primary" onClick={() => nav(`/learn/${cid}/words`)}>
              {t("common.back")}
            </button>
          </div>
        )}
        {queue && item && task && (
          <>
            <div className="stack tight">
              <div className="bar thin">
                <i style={{ width: `${(doneCount / Math.max(1, total)) * 100}%` }} />
              </div>
              <div className="row between xsmall muted">
                <span>{t("session.newCount", { a: outcomes.filter((o) => o.kind === "new").length, b: counts.newCount })}</span>
                <span>{t("session.reviewCount", { a: outcomes.filter((o) => o.kind === "review").length, b: counts.reviewCount })}</span>
              </div>
            </div>
            <div className="row">
              <span className={`chip ${item.kind === "new" ? "accent" : ""}`}>
                {item.requeue ? t("session.again") : item.kind === "new" ? t("session.newWord") : t("session.review")}
              </span>
              {task === "spell" && <span className="chip">{t("session.spell")}</span>}
              {task === "choice" && <span className="chip">{t("session.choice")}</span>}
            </div>
            {task === "card" && <CardTask key={`${i}-card`} item={item} onDone={finishTask} />}
            {task === "choice" && <ChoiceTask key={`${i}-choice`} item={item} onDone={finishTask} />}
            {task === "spell" && <SpellTask key={`${i}-spell`} item={item} onDone={finishTask} />}
          </>
        )}
        {queue && queue.length > 0 && !item && <Summary cid={cid} outcomes={outcomes} />}
      </main>
    </div>
  );
}

function useAutoSpeak(text: string) {
  useEffect(() => {
    const id = setTimeout(() => speak(text, VOICE), 250);
    return () => clearTimeout(id);
  }, [text]);
}

function CardTask({ item, onDone }: { item: QueueItem; onDone: (r: VocabResult) => void }) {
  const w = item.word;
  useAutoSpeak(w.word);
  return (
    <>
      <section className="word-card" aria-label={t("card.aria")}>
        <div className="stack tight" style={{ gap: 10 }}>
          <div className="word-big">{w.word}</div>
          <div className="row nowrap" style={{ gap: 10 }}>
            {w.phonetic && <span className="phonetic">/{w.phonetic}/</span>}
            <SpeakButton text={w.word} />
          </div>
        </div>
        <div className="divider" />
        <div className="stack tight">
          <span className="label" style={{ color: "var(--text-4)" }}>{t("card.meaning")}</span>
          <Senses w={w} big />
        </div>
        {w.forms.length > 0 && (
          <div className="stack tight">
            <span className="label" style={{ color: "var(--text-4)" }}>{t("card.forms")}</span>
            <span className="small soft">{w.forms.map((f) => `${f.label} ${f.value}`).join(" · ")}</span>
          </div>
        )}
      </section>
      <p className="small muted">{t("card.hint")}</p>
      <div className="bottom-actions">
        <div className="btn-row wrap" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
          {/* bei neuen Wörtern ist „kenne ich nicht“ normal und zählt nicht als falsch; gewertet wird die Prüfung danach */}
          <button className="btn lg danger" onClick={() => onDone(item.kind === "new" ? "hard" : "again")}>
            {t("card.unknown")}
          </button>
          <button className="btn lg" onClick={() => onDone("hard")}>
            {t("card.some")}
          </button>
          <button className="btn lg primary" onClick={() => onDone("good")}>
            {t("card.known")}
          </button>
        </div>
      </div>
    </>
  );
}

function ChoiceTask({ item, onDone }: { item: QueueItem; onDone: (r: VocabResult) => void }) {
  const w = item.word;
  const [picked, setPicked] = useState<string | null>(null);
  useAutoSpeak(w.word);
  const options = item.choices ?? [w.gloss];
  const right = picked === w.gloss;
  return (
    <>
      <section className="word-card" aria-label={t("session.choice")}>
        <div className="stack tight" style={{ gap: 10 }}>
          <div className="word-big">{w.word}</div>
          <div className="row nowrap" style={{ gap: 10 }}>
            {w.phonetic && <span className="phonetic">/{w.phonetic}/</span>}
            <SpeakButton text={w.word} />
          </div>
        </div>
        <div className="choices" role="radiogroup" aria-label={t("choice.pick")}>
          {options.map((o, k) => {
            const isAns = picked !== null && o === w.gloss;
            const isBad = picked === o && o !== w.gloss;
            return (
              <button key={o} type="button" role="radio" aria-checked={picked === o} disabled={picked !== null}
                className={`choice ${isAns ? "right" : ""} ${isBad ? "wrong" : ""}`} onClick={() => setPicked(o)}>
                <span className="key">{"ABCD"[k]}</span>
                <span>{o}</span>
              </button>
            );
          })}
        </div>
      </section>
      {picked !== null && (
        <div className={`feedback ${right ? "right" : "wrong"}`} role="status">
          <span className="badge">{right ? <Check size={16} strokeWidth={2.4} /> : <X size={16} strokeWidth={2.4} />}</span>
          <div className="stack tight">
            <span className="head">{right ? t("choice.right") : t("choice.wrong")}</span>
            <div className="body">
              <Senses w={w} />
            </div>
          </div>
        </div>
      )}
      <div className="bottom-actions">
        <button className="btn primary lg block" disabled={picked === null} onClick={() => onDone(right ? "good" : "again")}>
          {t("common.continue")}
        </button>
      </div>
    </>
  );
}

function normalize(s: string) {
  return s.trim().toLowerCase().replace(/\s+/g, " ").replace(/[’`]/g, "'");
}

function SpellTask({ item, onDone }: { item: QueueItem; onDone: (r: VocabResult) => void }) {
  const w = item.word;
  const target = w.word;
  const [typed, setTyped] = useState("");
  const [hints, setHints] = useState(0);
  const [errors, setErrors] = useState(0);
  const [state, setState] = useState<"typing" | "right" | "failed">("typing");
  const [shake, setShake] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useAutoSpeak(target);

  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 80);
  }, []);

  const chars = useMemo(() => Array.from(target), [target]);
  const tp = typed;
  const prefixOk = (() => {
    let n = 0;
    while (n < tp.length && n < target.length && tp[n].toLowerCase() === target[n].toLowerCase()) n++;
    return n;
  })();
  const letters = t("spell.letters", { n: chars.filter((c) => c !== " ").length });

  function check() {
    if (state !== "typing") return;
    if (!typed.trim()) return;
    if (normalize(typed) === normalize(target)) {
      setState("right");
      return;
    }
    const e = errors + 1;
    setErrors(e);
    setShake(true);
    setTimeout(() => setShake(false), 350);
    if (e >= 2) setState("failed");
  }

  function hint() {
    if (state !== "typing") return;
    setHints((h) => h + 1);
    setTyped(target.slice(0, Math.min(target.length, prefixOk + 1)));
    inputRef.current?.focus();
  }

  const result: VocabResult = state === "failed" ? "again" : hints === 0 && errors === 0 ? "good" : "hard";

  return (
    <>
      <div className="page-head">
        <h2 style={{ fontSize: "1.25rem" }}>{t("spell.title")}</h2>
      </div>
      <section className="word-card" style={{ alignItems: "center" }} aria-label={t("session.spell")}>
        <button className="play-big" onClick={() => speak(target, VOICE)} disabled={!canSpeak()} aria-label={t("spell.replay")}>
          <Volume2 size={30} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <div className="center soft">
          <Senses w={w} />
        </div>
        <div className="slots" aria-label={letters}>
          {chars.map((c, k) => {
            if (c === " ") return <span key={k} className="gap" />;
            const ch = state === "failed" ? c : tp[k] ?? "";
            const cls = state === "failed" ? "done" : k < tp.length ? (k < prefixOk ? "done" : "bad") : k === tp.length ? "cur" : "";
            return (
              <span key={k} className={cls}>
                {ch}
              </span>
            );
          })}
        </div>
      </section>
      <div className="field">
        <label htmlFor="spell-input">{t("spell.input")}</label>
        <input
          id="spell-input"
          ref={inputRef}
          className={`spell-input ${shake ? "wrong" : ""}`}
          value={typed}
          maxLength={target.length + 4}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          readOnly={state !== "typing"}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (state === "typing") check();
              else onDone(result);
            }
          }}
        />
        <span className="xsmall muted">
          {t("spell.rules", { letters })}
          {errors === 1 && state === "typing" ? t("spell.tryAgain") : ""}
        </span>
      </div>
      {state !== "typing" && (
        <div className={`feedback ${state === "right" ? "right" : "wrong"}`} role="status">
          <span className="badge">{state === "right" ? <Check size={16} strokeWidth={2.4} /> : <X size={16} strokeWidth={2.4} />}</span>
          <div className="stack tight">
            <span className="head">{state === "right" ? (result === "good" ? t("spell.right") : t("spell.rightHint")) : t("spell.solution")}</span>
            <div className="body">
              <b style={{ fontSize: "1.125rem" }}>{target}</b> {w.phonetic && <span className="muted">/{w.phonetic}/</span>}
            </div>
          </div>
        </div>
      )}
      <div className="bottom-actions">
        {state === "typing" ? (
          <div className="btn-row">
            <button className="btn lg" onClick={hint}>
              <Lightbulb size={18} aria-hidden="true" /> {t("spell.hint")}
            </button>
            <button className="btn primary lg" onClick={check} disabled={!typed.trim()}>
              {t("spell.check")}
            </button>
          </div>
        ) : (
          <button className="btn primary lg block" onClick={() => onDone(result)}>
            {t("common.continue")}
          </button>
        )}
      </div>
    </>
  );
}

function Summary({ cid, outcomes }: { cid: string; outcomes: Outcome[] }) {
  const wrong = outcomes.filter((o) => o.result === "again");
  const learned = outcomes.filter((o) => o.kind === "new").length;
  const reviewed = outcomes.filter((o) => o.kind === "review").length;
  const ok = outcomes.length - wrong.length;
  return (
    <div className="stack loose">
      <section className="card pad-lg stack loose">
        <div className="page-head">
          <span className="eyebrow">{t("sum.done")}</span>
          <h1>{t("sum.passed", { ok, n: outcomes.length })}</h1>
        </div>
        <div className="grid stats3">
          <div className="stat">
            <b>{learned}</b>
            <span>{t("sum.new")}</span>
          </div>
          <div className="stat">
            <b>{reviewed}</b>
            <span>{t("sum.review")}</span>
          </div>
          <div className="stat">
            <b>{wrong.length}</b>
            <span>{t("sum.wrong")}</span>
          </div>
        </div>
        <p className="small soft">{t("sum.text")}</p>
      </section>
      {wrong.length > 0 && (
        <section className="card flush" aria-label={t("sum.wrongAria")}>
          <div className="rows">
            {wrong.map((o) => (
              <div key={o.word.id} className="r">
                <div className="grow">
                  <b>{o.word.word}</b> <span className="small muted">/{o.word.phonetic}/</span>
                  <div className="small soft">{o.word.gloss}</div>
                </div>
                <SpeakButton text={o.word.word} size={40} label={t("words.readAloud", { word: o.word.word })} />
              </div>
            ))}
          </div>
        </section>
      )}
      <div className="stack">
        <Link className="btn primary lg block" to={`/learn/${cid}/words`}>
          {t("sum.backWords")}
        </Link>
        <Link className="btn lg block" to={`/learn/${cid}`}>
          {t("sum.backToday")}
        </Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Wortlisten

const LISTS = [
  { id: "wrong", label: "words.wrong" },
  { id: "learned", label: "words.learned" },
  { id: "mastered", label: "words.mastered" },
] as const;

export function WordList() {
  const { cid = "", which = "wrong" } = useParams();
  const nav = useNavigate();
  const list = (LISTS.find((l) => l.id === which) ?? LISTS[0]).id;
  const { data, error, loading, reload } = useLoad(() => api.vocabWords(cid, list), [cid, list]);
  return (
    <>
      <TopBar title={t("list.title")} back={`/learn/${cid}/words`} />
      <main className="page with-bar">
        <div className="segmented" role="tablist" aria-label={t("list.title")}>
          {LISTS.map((l) => (
            <button key={l.id} role="tab" aria-selected={l.id === list}
              onClick={() => nav(`/learn/${cid}/words/list/${l.id}`, { replace: true })}>
              {t(l.label)}
            </button>
          ))}
        </div>
        {loading && !data && <Loading />}
        {!!error && <ErrorBox error={error} onRetry={reload} />}
        {data && data.length === 0 && <div className="empty">{t("list.empty")}</div>}
        {data && data.length > 0 && (
          <section className="card flush">
            <div className="rows">
              {data.map((w) => (
                <div key={w.id} className="r">
                  <div className="grow">
                    <div className="row" style={{ gap: 8 }}>
                      <b>{w.word}</b>
                      {w.phonetic && <span className="small muted">/{w.phonetic}/</span>}
                    </div>
                    <div className="small soft">{w.gloss}</div>
                  </div>
                  <Mastery n={Math.min(3, Math.floor((w.state.step + 1) / 2))} />
                  <SpeakButton text={w.word} size={40} label={t("words.readAloud", { word: w.word })} />
                </div>
              ))}
            </div>
          </section>
        )}
        {data && data.length > 0 && (
          <p className="xsmall muted center">{t("list.count", { n: data.length })}</p>
        )}
      </main>
    </>
  );
}
