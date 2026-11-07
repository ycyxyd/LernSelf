import { Lightbulb, MessageSquare } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { TutorPanel } from "../components/TutorPanel";
import { ErrorBox, Loading, Mastery, SubjectIcon, TopBar, useLoad } from "../components/ui";
import { api } from "../lib/api";

export function TopicPage() {
  const { cid = "", tid = "" } = useParams();
  const { data: t, error, loading, reload } = useLoad(() => api.topic(cid, tid), [cid, tid]);
  const [tutor, setTutor] = useState<null | "explain" | "chat">(null);

  if (loading && !t) return <Loading />;
  if (error && !t)
    return (
      <main className="page">
        <ErrorBox error={error} onRetry={reload} />
      </main>
    );
  if (!t) return null;

  const weakPre = t.prerequisites.filter((p) => p.strength === "hard" && (p.stars ?? 0) < 1);

  return (
    <div className="no-tabs">
      <TopBar title={t.name} sub={`${t.gradeLabel} · ${t.unit.replace(/^.*?册\s*/, "")}`} back={`/learn/${cid}/courses/${t.subject}/${t.grade}`} />
      <main className="page with-bar">
        <div className="row" style={{ gap: 6 }}>
          <span className="chip">
            <SubjectIcon id={t.subject} size={14} /> {t.gradeLabel}
          </span>
          {t.domain && <span className="chip">{t.domain}</span>}
        </div>
        <h1>{t.name}</h1>

        <section className="card row between">
          <div className="stack tight" style={{ gap: 2 }}>
            <span className="label">我的掌握度</span>
            <span className="small muted">
              {t.state?.attempts ? `做过 ${t.state.attempts} 题，答对 ${t.state.correct ?? 0} 题` : "还没有练习"}
              {t.state?.due ? " · 到复习时间了" : ""}
            </span>
          </div>
          <Mastery n={t.state?.stars ?? 0} />
        </section>

        {t.summary && (
          <section className="card stack">
            <h2>要点</h2>
            <p className="soft">{t.summary}</p>
          </section>
        )}
        {t.goals.length > 0 && (
          <section className="card stack">
            <h2>学会的标准</h2>
            <ul style={{ margin: 0, paddingLeft: "1.2em" }} className="soft">
              {t.goals.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </section>
        )}

        {weakPre.length > 0 && <div className="notice">这个知识点要用到下面的先修内容，建议先复习。</div>}

        <div className="stack">
          {t.questionCount > 0 ? (
            <Link className="btn primary lg block" to={`/learn/${cid}/practice/${t.id}`}>
              开始练习
            </Link>
          ) : (
            <div className="card small soft">这个知识点还没有练习题，可以先请 AI 助教讲解。</div>
          )}
          <button className="btn lg block" onClick={() => setTutor("explain")}>
            <Lightbulb size={18} aria-hidden="true" /> AI 助教讲解
          </button>
        </div>

        {t.prerequisites.length > 0 && (
          <section className="stack">
            <h2>先修知识</h2>
            <div className="card flush">
              <div className="rows">
                {t.prerequisites.map((p) => (
                  <Link key={p.id} className="r" to={`/learn/${cid}/topic/${p.id}`}>
                    <div className="grow">
                      <div>{p.name}</div>
                      <div className="xsmall muted">
                        {p.gradeLabel}
                        {p.strength === "soft" ? " · 有帮助" : " · 必需"}
                      </div>
                    </div>
                    <Mastery n={p.stars ?? 0} />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}
        {t.next.length > 0 && (
          <section className="stack">
            <h2>后续内容</h2>
            <div className="row" style={{ gap: 8 }}>
              {t.next.slice(0, 8).map((n) => (
                <Link key={n.id} to={`/learn/${cid}/topic/${n.id}`} className="chip" style={{ minHeight: 32 }}>
                  {n.name}
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
      {!tutor && (
        <button className="btn primary tutor-fab round" onClick={() => setTutor("chat")}>
          <MessageSquare size={18} aria-hidden="true" /> 问 AI 助教
        </button>
      )}
      {tutor && (
        <TutorPanel cid={cid} topicId={t.id} topicName={t.name} start={tutor === "explain" ? { mode: "explain" } : null}
          onClose={() => setTutor(null)} />
      )}
    </div>
  );
}
