import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { QuestionView, type SubmitPayload } from "../components/QuestionView";
import { Confetti, ErrorBox, Loading, Mascot, SUBJECT_ICON, TopBar, useLoad } from "../components/ui";
import { ApiError, api } from "../lib/api";
import { useMeta } from "../lib/meta";
import type { DiagPayload, DiagStatus, DiagSummary } from "../lib/types";

const STATUS: Record<DiagStatus, { label: string; cls: string }> = {
  mastered: { label: "已掌握", cls: "good" },
  shaky: { label: "不太稳", cls: "warn" },
  weak: { label: "要补", cls: "bad" },
  unknown: { label: "没测到", cls: "" },
};

export function DiagnoseStart() {
  const { cid = "" } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const home = useLoad(() => api.home(cid), [cid]);
  const past = useLoad(() => api.diagnoses(cid), [cid]);
  const [subject, setSubject] = useState(sp.get("subject") || "");
  const [grade, setGrade] = useState<number | null>(null);
  const [unit, setUnit] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);

  useEffect(() => {
    if (!home.data) return;
    if (!subject && home.data.subjects[0]) setSubject(home.data.subjects[0].id);
  }, [home.data, subject]);

  const subj = home.data?.subjects.find((s) => s.id === subject);
  useEffect(() => {
    if (!subj || !home.data) return;
    const g = home.data.child.grade;
    setGrade(subj.grades.some((x) => x.grade === g) ? g : subj.grades[subj.grades.length - 1]?.grade ?? null);
    setUnit("");
  }, [subj, home.data]);

  const units = useLoad(
    () => (subject && grade ? api.units(subject, grade) : Promise.resolve(null)),
    [subject, grade],
  );

  async function start() {
    if (!subject || !grade) return;
    setBusy(true);
    setErr(null);
    try {
      const d = await api.startDiagnosis(cid, { subject, grade, unit: unit || undefined });
      nav(`/learn/${cid}/diagnose/${d.id}`, { replace: true });
    } catch (e) {
      setErr(e);
      setBusy(false);
    }
  }

  if (home.loading && !home.data) return <Loading />;

  return (
    <>
      <TopBar title="摸底小测验" back={`/learn/${cid}`} />
      <main className="page narrow">
        <div className="hero">
          <Mascot size={68} mood="think" />
          <div>
            <h1>找找哪里还不牢</h1>
            <div className="muted">不会的题可以点「这题我还不会」，不算失败。做完小灯会给你排一条学习路线。</div>
          </div>
        </div>

        <div className="card" style={{ marginTop: 16 }}>
          <div className="label">科目</div>
          <div className="seg" style={{ margin: "6px 0 14px" }}>
            {home.data?.subjects.map((s) => (
              <button key={s.id} aria-pressed={s.id === subject} onClick={() => setSubject(s.id)}>
                {SUBJECT_ICON[s.id]} {s.name}
              </button>
            ))}
          </div>
          {subj && (
            <>
              <div className="label">年级</div>
              <div className="seg" style={{ margin: "6px 0 14px" }}>
                {subj.grades.map((g) => (
                  <button key={g.grade} aria-pressed={g.grade === grade} onClick={() => setGrade(g.grade)}>
                    {g.label}
                  </button>
                ))}
              </div>
            </>
          )}
          {units.data && (
            <div className="field">
              <label htmlFor="unit">范围</label>
              <select id="unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
                <option value="">整册摸底（约 20 到 30 题）</option>
                {units.data.units.map((u) => (
                  <option key={u.unit} value={u.unit}>
                    {u.unit}（{u.topics.length} 个知识点）
                  </option>
                ))}
              </select>
            </div>
          )}
          {!!err && <ErrorBox error={err} />}
          <button className="btn primary lg block" disabled={busy || !subject || !grade} onClick={start}>
            {busy ? "准备题目…" : "开始"}
          </button>
        </div>

        {past.data && past.data.length > 0 && (
          <section className="section">
            <h2>以前的摸底</h2>
            <div className="stack">
              {past.data.slice(0, 8).map((d) => (
                <Link key={d.id} to={`/learn/${cid}/diagnose/${d.id}`} className="card tap">
                  <div className="row between">
                    <b>
                      {SUBJECT_ICON[d.subject]} {d.title}
                    </b>
                    <span className="chip">{d.done ? "已完成" : "没做完，继续"}</span>
                  </div>
                  <div className="muted tiny" style={{ marginTop: 4 }}>
                    {new Date(d.createdAt * 1000).toLocaleDateString("zh-CN")} · 做了 {d.asked} 题
                    {d.done && ` · 掌握 ${d.counts.mastered} · 要补 ${d.counts.weak}`}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  );
}

export function DiagnoseRun() {
  const { cid = "", did = "" } = useParams();
  const [state, setState] = useState<DiagPayload | null>(null);
  const [fb, setFb] = useState<DiagPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [timeUp, setTimeUp] = useState("");

  useEffect(() => {
    let alive = true;
    api
      .diagnosis(cid, did)
      .then((d) => alive && setState(d))
      .catch((e) => alive && setErr(e));
    return () => {
      alive = false;
    };
  }, [cid, did]);

  async function submit(p: SubmitPayload) {
    const q = state?.item?.question;
    if (!q) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api.answerDiagnosis(cid, did, { questionId: q.id, ...p });
      if (r.stale) setState(r);
      else setFb(r);
    } catch (e) {
      if (e instanceof ApiError && e.status === 423) setTimeUp(e.message);
      else setErr(e);
    } finally {
      setBusy(false);
    }
  }

  function next() {
    if (fb) setState(fb);
    setFb(null);
  }

  if (timeUp)
    return (
      <main className="page narrow center">
        <div className="celebrate">🌙</div>
        <h1>{timeUp}</h1>
        <Link className="btn primary lg" to={`/learn/${cid}`}>
          回到首页
        </Link>
      </main>
    );
  if (!state && !err) return <Loading text="小灯在准备题目…" />;

  const summary = state?.done ? state.summary : null;
  const prog = state?.progress;
  const q = state?.item?.question;

  return (
    <>
      <TopBar title={summary ? "摸底结果" : "摸底小测验"} back={`/learn/${cid}`} />
      <main className="page narrow">
        {!!err && <ErrorBox error={err} />}
        {!summary && state?.item && q && (
          <>
            <div className="row between" style={{ marginBottom: 10 }}>
              <span className="muted tiny">
                正在看：{state.item.topic.name}（{state.item.topic.gradeLabel}）
              </span>
              {prog && (
                <span className="muted tiny">
                  第 {prog.asked + 1} 题 · 最多 {prog.budget} 题
                </span>
              )}
            </div>
            {prog && (
              <div className="bar" style={{ marginBottom: 14 }}>
                <i style={{ width: `${Math.min(100, (prog.asked / prog.budget) * 100)}%` }} />
              </div>
            )}
            <QuestionView
              key={`${q.id}-${prog?.asked ?? 0}`}
              cid={cid}
              question={q}
              busy={busy}
              checked={fb ? { correct: fb.correct ?? null, reveal: fb.reveal! } : null}
              onSubmit={submit}
            />
            {fb && (
              <div className={`feedback ${fb.correct ? "right" : "wrong"}`} role="status">
                <h3>{fb.correct ? "答对了！" : "没关系，记下来了"}</h3>
                {!fb.correct && fb.reveal && (
                  <div>
                    正确答案：<b>{fb.reveal.answerText}</b>
                  </div>
                )}
                <button className="btn primary lg block" style={{ marginTop: 12 }} onClick={next}>
                  {fb.done ? "看结果" : "下一题 →"}
                </button>
              </div>
            )}
          </>
        )}
        {summary && <DiagResult cid={cid} s={summary} />}
      </main>
    </>
  );
}

function DiagResult({ cid, s }: { cid: string; s: DiagSummary }) {
  const { meta } = useMeta();
  const aiDraft = !!meta?.packs.some((p) => p.review_status === "ai-draft");
  const allGood = s.roots.length === 0 && s.path.length === 0;
  const first = s.path.find((p) => p.status !== "mastered");
  const testedCount = Object.keys(s.tested ?? {}).length;
  const testedMastered = Object.values(s.tested ?? {}).filter((v) => v === "mastered").length;
  const inferred = Math.max(0, s.counts.mastered - testedMastered);
  return (
    <div className="stack">
      <Confetti show={allGood} />
      <div className="card center">
        <Mascot size={80} mood={allGood ? "cheer" : "happy"} />
        <h1 style={{ marginTop: 8 }}>{allGood ? "全部过关！" : "摸底完成！"}</h1>
        <p className="muted">
          做了 {s.asked} 道题，答对 {s.correct} 道。
          {allGood ? "这部分学得很扎实，可以去学新内容了。" : "小灯已经把要补的内容排进今天的任务里了。"}
        </p>
        {inferred > 0 && (
          <p className="muted tiny">
            直接测了 {testedCount} 个知识点，另外 {inferred} 个是根据先修关系推断已经掌握的。
          </p>
        )}
        <div className="row" style={{ justifyContent: "center" }}>
          {(["mastered", "shaky", "weak"] as DiagStatus[]).map((k) => (
            <span key={k} className={`chip ${STATUS[k].cls}`}>
              {STATUS[k].label} {s.counts[k]}
            </span>
          ))}
        </div>
      </div>

      {s.roots.length > 0 && (
        <div className="card">
          <h2>🔎 卡住的根源</h2>
          <p className="muted tiny">这些点没掌握，而且它们需要的先修都没问题，所以从这里补最有效。</p>
          <div className="stack">
            {s.roots.map((r) => (
              <Link key={r.id} to={`/learn/${cid}/topic/${r.id}`} className="row between" style={{ color: "inherit" }}>
                <span>
                  <b>{r.name}</b> <span className="muted tiny">{r.gradeLabel}</span>
                </span>
                <span className="chip bad">要补</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {s.path.length > 0 && (
        <div className="card">
          <h2>🗺️ 学习路线</h2>
          <p className="muted tiny">按先后顺序，一个一个学。</p>
          <ol style={{ paddingLeft: "1.3em", margin: 0 }}>
            {s.path.map((p) => (
              <li key={p.id} style={{ marginBottom: 8 }}>
                <Link to={`/learn/${cid}/topic/${p.id}`} style={{ color: "inherit" }}>
                  <b>{p.name}</b>
                </Link>{" "}
                <span className="muted tiny">{p.gradeLabel}</span>{" "}
                <span className={`chip ${STATUS[p.status].cls}`}>{STATUS[p.status].label}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="stack">
        {first && (
          <Link className="btn primary lg block" to={`/learn/${cid}/topic/${first.id}`}>
            从「{first.name}」开始学
          </Link>
        )}
        <Link className="btn lg block" to={`/learn/${cid}`}>
          回到首页
        </Link>
      </div>
      <p className="muted tiny center">
        诊断结果是根据作答推断的，仅供参考。{aiDraft && "部分题目和先修关系是 AI 生成的初稿，未经教师逐一审核。"}
      </p>
    </div>
  );
}
