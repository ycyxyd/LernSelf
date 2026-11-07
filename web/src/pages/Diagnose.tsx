import { Check, ChevronRight, Clock, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { QuestionView, type SubmitPayload } from "../components/QuestionView";
import { ErrorBox, Loading, TopBar, useLoad } from "../components/ui";
import { ApiError, api } from "../lib/api";
import { useMeta } from "../lib/meta";
import type { DiagPayload, DiagStatus, DiagSummary } from "../lib/types";

const STATUS: Record<DiagStatus, { label: string; cls: string }> = {
  mastered: { label: "已掌握", cls: "good" },
  shaky: { label: "不稳", cls: "warn" },
  weak: { label: "需要补", cls: "bad" },
  unknown: { label: "未测", cls: "" },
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
    if (home.data && !subject && home.data.subjects[0]) setSubject(home.data.subjects[0].id);
  }, [home.data, subject]);

  const subj = home.data?.subjects.find((s) => s.id === subject);
  useEffect(() => {
    if (!subj || !home.data) return;
    const g = home.data.child.grade;
    setGrade(subj.grades.some((x) => x.grade === g) ? g : subj.grades[subj.grades.length - 1]?.grade ?? null);
    setUnit("");
  }, [subj, home.data]);

  const units = useLoad(() => (subject && grade ? api.units(subject, grade) : Promise.resolve(null)), [subject, grade]);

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
    <div className="no-tabs">
      <TopBar title="摸底测评" back={`/learn/${cid}`} />
      <main className="page narrow with-bar">
        <div className="page-head">
          <h1>找出需要补的知识点</h1>
          <p className="soft small">不会的题可以直接跳过。测评结束后会按先修顺序生成学习路线。</p>
        </div>

        <section className="card stack loose">
          <div className="field">
            <span className="label">科目</span>
            <div className="pills">
              {home.data?.subjects.map((s) => (
                <button key={s.id} aria-pressed={s.id === subject} onClick={() => setSubject(s.id)}>
                  {s.name}
                </button>
              ))}
            </div>
          </div>
          {subj && (
            <div className="field">
              <label htmlFor="dgrade">年级</label>
              <select id="dgrade" className="input" value={grade ?? ""} onChange={(e) => setGrade(Number(e.target.value))}>
                {subj.grades.map((g) => (
                  <option key={g.grade} value={g.grade}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          {units.data && (
            <div className="field">
              <label htmlFor="unit">范围</label>
              <select id="unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
                <option value="">整册测评（约 20 到 30 题）</option>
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
            {busy ? "正在准备题目" : "开始测评"}
          </button>
        </section>

        {past.data && past.data.length > 0 && (
          <section className="stack">
            <h2>以前的测评</h2>
            <div className="card flush">
              <div className="rows">
                {past.data.slice(0, 8).map((d) => (
                  <Link key={d.id} to={`/learn/${cid}/diagnose/${d.id}`} className="r">
                    <div className="grow">
                      <div>{d.title}</div>
                      <div className="xsmall muted">
                        {new Date(d.createdAt * 1000).toLocaleDateString("zh-CN")} · {d.asked} 题
                        {d.done && ` · 已掌握 ${d.counts.mastered} · 需要补 ${d.counts.weak}`}
                      </div>
                    </div>
                    <span className={`chip ${d.done ? "" : "accent"}`}>{d.done ? "已完成" : "继续"}</span>
                    <ChevronRight size={18} aria-hidden="true" style={{ color: "var(--muted-icon)" }} />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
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
      <main className="page narrow">
        <div className="notice info">
          <Clock size={18} aria-hidden="true" />
          <div>{timeUp}</div>
        </div>
        <Link className="btn primary lg block" to={`/learn/${cid}`}>
          返回今日
        </Link>
      </main>
    );
  if (!state && !err) return <Loading text="正在准备题目" />;

  const summary = state?.done ? state.summary : null;
  const prog = state?.progress;
  const q = state?.item?.question;

  return (
    <div className="no-tabs">
      <TopBar title={summary ? "测评结果" : "摸底测评"} back={`/learn/${cid}`}
        right={!summary && prog ? `第 ${prog.asked + 1} 题` : undefined} />
      <main className="page narrow with-bar">
        {!!err && <ErrorBox error={err} />}
        {!summary && state?.item && q && (
          <>
            <div className="stack tight">
              {prog && (
                <div className="bar thin">
                  <i style={{ width: `${Math.min(100, (prog.asked / prog.budget) * 100)}%` }} />
                </div>
              )}
              <div className="row between xsmall muted">
                <span>
                  {state.item.topic.name} · {state.item.topic.gradeLabel}
                </span>
                {prog && <span>最多 {prog.budget} 题</span>}
              </div>
            </div>
            <QuestionView key={`${q.id}-${prog?.asked ?? 0}`} cid={cid} question={q} busy={busy}
              checked={fb ? { correct: fb.correct ?? null, reveal: fb.reveal! } : null} onSubmit={submit} />
            {fb && (
              <>
                <section className={`feedback ${fb.correct ? "right" : "wrong"}`} role="status">
                  <span className="badge">{fb.correct ? <Check size={16} strokeWidth={2.4} /> : <X size={16} strokeWidth={2.4} />}</span>
                  <div className="stack tight">
                    <span className="head">{fb.correct ? "回答正确" : "已记录"}</span>
                    {!fb.correct && fb.reveal && (
                      <span className="body">
                        正确答案：<b>{fb.reveal.answerText}</b>
                      </span>
                    )}
                  </div>
                </section>
                <div className="bottom-actions">
                  <button className="btn primary lg block" onClick={next}>
                    {fb.done ? "查看结果" : "下一题"}
                  </button>
                </div>
              </>
            )}
          </>
        )}
        {summary && <DiagResult cid={cid} s={summary} />}
      </main>
    </div>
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
    <div className="stack loose">
      <section className="card pad-lg stack loose">
        <div className="page-head">
          <span className="eyebrow">测评完成</span>
          <h1>
            {allGood
              ? "这部分已经掌握"
              : s.roots.length
                ? `需要补 ${s.roots.length} 个知识点`
                : `有 ${s.path.filter((p) => p.status !== "mastered").length} 个知识点还不太稳`}
          </h1>
          <p className="small soft">
            共 {s.asked} 题，答对 {s.correct} 题。{allGood ? "可以开始学习新内容。" : "要补的内容已经排进今日计划。"}
          </p>
        </div>
        <div className="grid stats3">
          {(["mastered", "shaky", "weak"] as DiagStatus[]).map((k) => (
            <div key={k} className="stat">
              <b>{s.counts[k]}</b>
              <span>{STATUS[k].label}</span>
            </div>
          ))}
        </div>
        {inferred > 0 && (
          <p className="xsmall muted">
            直接测了 {testedCount} 个知识点，另外 {inferred} 个根据先修关系推断为已掌握。
          </p>
        )}
      </section>

      {s.roots.length > 0 && (
        <section className="stack">
          <h2>薄弱点的根源</h2>
          <p className="small muted">这些知识点没有掌握，而且它们的先修都没有问题，从这里开始补最有效。</p>
          <div className="card flush">
            <div className="rows">
              {s.roots.map((r) => (
                <Link key={r.id} to={`/learn/${cid}/topic/${r.id}`} className="r">
                  <div className="grow">
                    <div>{r.name}</div>
                    <div className="xsmall muted">{r.gradeLabel}</div>
                  </div>
                  <span className="chip bad">需要补</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {s.path.length > 0 && (
        <section className="stack">
          <h2>学习路线</h2>
          <div className="card flush">
            <div className="rows">
              {s.path.map((p, i) => (
                <Link key={p.id} to={`/learn/${cid}/topic/${p.id}`} className="r">
                  <span className="small muted" style={{ width: 20 }}>{i + 1}</span>
                  <div className="grow">
                    <div>{p.name}</div>
                    <div className="xsmall muted">{p.gradeLabel}</div>
                  </div>
                  <span className={`chip ${STATUS[p.status].cls}`}>{STATUS[p.status].label}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <div className="stack">
        {first && (
          <Link className="btn primary lg block" to={`/learn/${cid}/topic/${first.id}`}>
            从「{first.name}」开始
          </Link>
        )}
        <Link className="btn lg block" to={`/learn/${cid}`}>
          返回今日
        </Link>
      </div>
      <p className="xsmall muted center">
        测评结果根据作答推断，仅供参考。{aiDraft && "部分题目和先修关系是 AI 生成的初稿，未经教师逐一审核。"}
      </p>
    </div>
  );
}
