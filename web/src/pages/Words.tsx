import { Check, Clock, Lightbulb, Volume2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChildShell, ErrorBox, Footer, Loading, Mastery, TopBar, useLoad } from "../components/ui";
import { ApiError, api } from "../lib/api";
import { canSpeak, speak } from "../lib/speech";
import type { VocabItem, VocabResult, VocabWord } from "../lib/types";

const RANK: Record<VocabResult, number> = { again: 0, hard: 1, good: 2 };
const worst = (a: VocabResult, b: VocabResult): VocabResult => (RANK[a] <= RANK[b] ? a : b);

function SpeakButton({ text, size = 44, label = "播放发音" }: { text: string; size?: number; label?: string }) {
  const ok = canSpeak();
  return (
    <button
      type="button"
      className="btn icon round"
      style={{ width: size, minWidth: size, minHeight: size, color: "var(--accent)" }}
      onClick={() => speak(text)}
      disabled={!ok}
      aria-label={label}
      title={ok ? label : "这台设备不支持语音朗读"}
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

// ---------------------------------------------------------------- 单词首页

export function Words() {
  const { cid = "" } = useParams();
  const { data, error, loading, reload } = useLoad(() => api.vocab(cid), [cid]);
  const timeUp = !!data && data.dailyMinutes > 0 && data.minutesToday >= data.dailyMinutes;
  const left = data ? data.today.newLeft + data.today.dueLeft : 0;
  const minutes = data ? Math.max(1, Math.round(data.today.newLeft * 0.8 + data.today.dueLeft * 0.3)) : 0;

  return (
    <ChildShell cid={cid}>
      <main className="page">
        <div className="page-head">
          <h1>单词</h1>
          {data?.book && <span className="soft small">{data.book.name} · {data.book.level}</span>}
        </div>
        {loading && !data && <Loading />}
        {!!error && <ErrorBox error={error} onRetry={reload} />}
        {data && !data.available && <div className="card soft">服务器上没有可用的词库。</div>}
        {data?.book && (
          <>
            <section className="card stack loose" aria-label="今日单词">
              <div className="section-title">
                <h2>今日单词</h2>
                <span className="small soft">每天 {data.dailyNew} 个新词</span>
              </div>
              <div className="grid stats3">
                <div className="stat">
                  <b>{data.today.newLeft}</b>
                  <span>待学新词</span>
                </div>
                <div className="stat">
                  <b>{data.today.dueLeft}</b>
                  <span>待复习</span>
                </div>
                <div className="stat">
                  <b>{data.today.newDone + data.today.reviewedToday}</b>
                  <span>今天已完成</span>
                </div>
              </div>
              {timeUp ? (
                <div className="notice info">
                  <Clock size={18} aria-hidden="true" />
                  <div>今天的学习时间已用完，明天再继续。</div>
                </div>
              ) : left ? (
                <Link className="btn primary lg block" to={`/learn/${cid}/words/session`}>
                  开始学习 · 约 {minutes} 分钟
                </Link>
              ) : (
                <div className="notice good">
                  <Check size={18} aria-hidden="true" />
                  <div>今天的单词任务已完成。到期的单词明天会自动安排复习。</div>
                </div>
              )}
            </section>

            <section className="card stack" aria-label="词书进度">
              <div className="section-title">
                <h2>{data.book.name}</h2>
                <span className="small soft">
                  {data.totals.inBook} / {data.book.count}
                </span>
              </div>
              <div className="bar">
                <i style={{ width: `${(data.totals.inBook / Math.max(1, data.book.count)) * 100}%` }} />
              </div>
              <p className="xsmall muted">{data.book.description}。词库由家长在家长中心选择。</p>
            </section>

            <div className="grid stats3">
              <Link className="card stat" to={`/learn/${cid}/words/list/learned`} style={{ color: "inherit" }}>
                <b>{data.totals.learned}</b>
                <span>已学</span>
              </Link>
              <Link className="card stat" to={`/learn/${cid}/words/list/mastered`} style={{ color: "inherit" }}>
                <b>{data.totals.mastered}</b>
                <span>已掌握</span>
              </Link>
              <Link className="card stat" to={`/learn/${cid}/words/list/wrong`} style={{ color: "inherit" }}>
                <b>{data.totals.wrong}</b>
                <span>错词本</span>
              </Link>
            </div>

            {data.recentWrong.length > 0 && (
              <section className="stack" aria-label="最近答错">
                <div className="section-title">
                  <h2>最近答错</h2>
                  <Link className="small" to={`/learn/${cid}/words/list/wrong`}>
                    全部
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
                        <SpeakButton text={w.word} size={40} label={`朗读 ${w.word}`} />
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}
            <p className="xsmall muted">发音使用设备自带的语音朗读。词条来自 ECDICT（MIT 许可）。</p>
          </>
        )}
      </main>
      <Footer />
    </ChildShell>
  );
}

// ---------------------------------------------------------------- 学习一轮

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
  const [t, setT] = useState(0);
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
  const task = item ? item.tasks[t] : null;

  const finishTask = useCallback(
    (r: VocabResult) => {
      if (!queue || !item) return;
      const combined = worst(acc, r);
      if (t + 1 < item.tasks.length) {
        setAcc(combined);
        setT(t + 1);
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
          // 答错的词在这一轮最后再练一次（不再计分）
          setQueue((q) => [...(q ?? []), { ...item, requeue: true, tasks: item.choices ? ["card", "choice"] : ["card", "spell"] }]);
        }
      }
      setAcc("good");
      setT(0);
      setI(i + 1);
    },
    [queue, item, acc, t, i, cid],
  );

  const total = queue ? queue.filter((q) => !q.requeue).length : 0;
  const doneCount = outcomes.length;

  if (timeUp)
    return (
      <>
        <TopBar title="每日单词" back={`/learn/${cid}/words`} />
        <main className="page narrow">
          <div className="notice info">
            <Clock size={18} aria-hidden="true" />
            <div>{timeUp}</div>
          </div>
          <Link className="btn primary lg block" to={`/learn/${cid}`}>
            返回今日
          </Link>
        </main>
      </>
    );

  return (
    <div className="no-tabs" style={{ display: "flex", flexDirection: "column", minHeight: "100dvh" }}>
      <TopBar title="每日单词" back={`/learn/${cid}/words`} right={queue && item ? `${Math.min(doneCount + 1, total)} / ${total}` : undefined} />
      <main className="page narrow with-bar">
        {!!err && <ErrorBox error={err} />}
        {!queue && !err && <Loading text="正在准备单词" />}
        {queue && queue.length === 0 && (
          <div className="card stack">
            <p>今天没有需要学习或复习的单词。</p>
            <button className="btn primary" onClick={() => nav(`/learn/${cid}/words`)}>
              返回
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
                <span>
                  新词 {outcomes.filter((o) => o.kind === "new").length} / {counts.newCount}
                </span>
                <span>
                  复习 {outcomes.filter((o) => o.kind === "review").length} / {counts.reviewCount}
                </span>
              </div>
            </div>
            <div className="row">
              <span className={`chip ${item.kind === "new" ? "accent" : ""}`}>{item.requeue ? "再练一次" : item.kind === "new" ? "新词" : "复习"}</span>
              {task === "spell" && <span className="chip">拼写</span>}
              {task === "choice" && <span className="chip">选择释义</span>}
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
    const t = setTimeout(() => speak(text), 250);
    return () => clearTimeout(t);
  }, [text]);
}

function CardTask({ item, onDone }: { item: QueueItem; onDone: (r: VocabResult) => void }) {
  const w = item.word;
  useAutoSpeak(w.word);
  return (
    <>
      <section className="word-card" aria-label="单词卡">
        <div className="stack tight" style={{ gap: 10 }}>
          <div className="word-big">{w.word}</div>
          <div className="row nowrap" style={{ gap: 10 }}>
            {w.phonetic && <span className="phonetic">/{w.phonetic}/</span>}
            <SpeakButton text={w.word} />
          </div>
        </div>
        <div className="divider" />
        <div className="stack tight">
          <span className="label" style={{ color: "var(--text-4)" }}>释义</span>
          <Senses w={w} big />
        </div>
        {w.forms.length > 0 && (
          <div className="stack tight">
            <span className="label" style={{ color: "var(--text-4)" }}>词形</span>
            <span className="small soft">{w.forms.map((f) => `${f.label} ${f.value}`).join(" · ")}</span>
          </div>
        )}
      </section>
      <p className="small muted">先读两遍，记住拼写和意思。选一个最接近的程度，系统按记忆曲线安排复习。</p>
      <div className="bottom-actions">
        <div className="btn-row" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
          {/* 新词说「不认识」是正常的，不算答错；答错只看后面的检验 */}
          <button className="btn lg danger" onClick={() => onDone(item.kind === "new" ? "hard" : "again")}>
            不认识
          </button>
          <button className="btn lg" onClick={() => onDone("hard")}>
            有点印象
          </button>
          <button className="btn lg primary" onClick={() => onDone("good")}>
            认识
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
      <section className="word-card" aria-label="选择释义">
        <div className="stack tight" style={{ gap: 10 }}>
          <div className="word-big">{w.word}</div>
          <div className="row nowrap" style={{ gap: 10 }}>
            {w.phonetic && <span className="phonetic">/{w.phonetic}/</span>}
            <SpeakButton text={w.word} />
          </div>
        </div>
        <div className="choices" role="radiogroup" aria-label="选择正确的释义">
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
            <span className="head">{right ? "回答正确" : "回答不正确"}</span>
            <div className="body">
              <Senses w={w} />
            </div>
          </div>
        </div>
      )}
      <div className="bottom-actions">
        <button className="btn primary lg block" disabled={picked === null} onClick={() => onDone(right ? "good" : "again")}>
          继续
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
  const t = typed;
  const prefixOk = (() => {
    let n = 0;
    while (n < t.length && n < target.length && t[n].toLowerCase() === target[n].toLowerCase()) n++;
    return n;
  })();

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
        <h2 style={{ fontSize: "1.25rem" }}>听发音，写出这个单词</h2>
      </div>
      <section className="word-card" style={{ alignItems: "center" }} aria-label="拼写">
        <button className="play-big" onClick={() => speak(target)} disabled={!canSpeak()} aria-label="再听一遍">
          <Volume2 size={30} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <div className="center soft">
          <Senses w={w} />
        </div>
        <div className="slots" aria-label={`共 ${chars.filter((c) => c !== " ").length} 个字母`}>
          {chars.map((c, k) => {
            if (c === " ") return <span key={k} className="gap" />;
            const ch = state === "failed" ? c : t[k] ?? "";
            const cls = state === "failed" ? "done" : k < t.length ? (k < prefixOk ? "done" : "bad") : k === t.length ? "cur" : "";
            return (
              <span key={k} className={cls}>
                {ch}
              </span>
            );
          })}
        </div>
      </section>
      <div className="field">
        <label htmlFor="spell-input">你的拼写</label>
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
          共 {chars.filter((c) => c !== " ").length} 个字母 · 错 2 次后显示答案{errors === 1 && state === "typing" ? " · 不对，再试一次" : ""}
        </span>
      </div>
      {state !== "typing" && (
        <div className={`feedback ${state === "right" ? "right" : "wrong"}`} role="status">
          <span className="badge">{state === "right" ? <Check size={16} strokeWidth={2.4} /> : <X size={16} strokeWidth={2.4} />}</span>
          <div className="stack tight">
            <span className="head">{state === "right" ? (result === "good" ? "拼写正确" : "拼写正确（用了提示）") : "正确拼写"}</span>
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
              <Lightbulb size={18} aria-hidden="true" /> 提示一个字母
            </button>
            <button className="btn primary lg" onClick={check} disabled={!typed.trim()}>
              确认
            </button>
          </div>
        ) : (
          <button className="btn primary lg block" onClick={() => onDone(result)}>
            继续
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
          <span className="eyebrow">本轮完成</span>
          <h1>
            {ok} / {outcomes.length} 个单词过关
          </h1>
        </div>
        <div className="grid stats3">
          <div className="stat">
            <b>{learned}</b>
            <span>新学</span>
          </div>
          <div className="stat">
            <b>{reviewed}</b>
            <span>复习</span>
          </div>
          <div className="stat">
            <b>{wrong.length}</b>
            <span>记入错词本</span>
          </div>
        </div>
        <p className="small soft">过关的单词会在 1、2、4、7、15 天后再次出现，答错的明天再复习。</p>
      </section>
      {wrong.length > 0 && (
        <section className="card flush" aria-label="本轮答错">
          <div className="rows">
            {wrong.map((o) => (
              <div key={o.word.id} className="r">
                <div className="grow">
                  <b>{o.word.word}</b> <span className="small muted">/{o.word.phonetic}/</span>
                  <div className="small soft">{o.word.gloss}</div>
                </div>
                <SpeakButton text={o.word.word} size={40} label={`朗读 ${o.word.word}`} />
              </div>
            ))}
          </div>
        </section>
      )}
      <div className="stack">
        <Link className="btn primary lg block" to={`/learn/${cid}/words`}>
          返回单词
        </Link>
        <Link className="btn lg block" to={`/learn/${cid}`}>
          返回今日
        </Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 词表

const LISTS = [
  { id: "wrong", label: "错词本" },
  { id: "learned", label: "已学" },
  { id: "mastered", label: "已掌握" },
] as const;

export function WordList() {
  const { cid = "", which = "wrong" } = useParams();
  const nav = useNavigate();
  const list = (LISTS.find((l) => l.id === which) ?? LISTS[0]).id;
  const { data, error, loading, reload } = useLoad(() => api.vocabWords(cid, list), [cid, list]);
  return (
    <>
      <TopBar title="词表" back={`/learn/${cid}/words`} />
      <main className="page with-bar">
        <div className="segmented" role="tablist" aria-label="词表">
          {LISTS.map((l) => (
            <button key={l.id} role="tab" aria-selected={l.id === list}
              onClick={() => nav(`/learn/${cid}/words/list/${l.id}`, { replace: true })}>
              {l.label}
            </button>
          ))}
        </div>
        {loading && !data && <Loading />}
        {!!error && <ErrorBox error={error} onRetry={reload} />}
        {data && data.length === 0 && <div className="empty">这里还没有单词。</div>}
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
                  <SpeakButton text={w.word} size={40} label={`朗读 ${w.word}`} />
                </div>
              ))}
            </div>
          </section>
        )}
        {data && data.length > 0 && (
          <p className="xsmall muted center">
            共 {data.length} 个 · 掌握度按复习间隔计算
          </p>
        )}
      </main>
    </>
  );
}
