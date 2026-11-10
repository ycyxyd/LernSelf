import { Lightbulb, MessageSquare, Sparkles } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { TutorPanel } from "../components/TutorPanel";
import { ErrorBox, Loading, Mastery, SubjectIcon, TopBar, useLoad } from "../components/ui";
import { t } from "../i18n";
import { api } from "../lib/api";

export function unitLabel(unit: string): string {
  return unit.replace(/^.*?册\s*/, "");
}

export function TopicPage() {
  const { cid = "", tid = "" } = useParams();
  const { data: tp, error, loading, reload } = useLoad(() => api.topic(cid, tid), [cid, tid]);
  const [tutor, setTutor] = useState<null | "explain" | "chat">(null);

  if (loading && !tp) return <Loading />;
  if (error && !tp)
    return (
      <main className="page">
        <ErrorBox error={error} onRetry={reload} />
      </main>
    );
  if (!tp) return null;

  const weakPre = tp.prerequisites.filter((p) => p.strength === "hard" && (p.stars ?? 0) < 1);
  const back = tp.path ? `/learn/${cid}/paths/${tp.path}` : `/learn/${cid}/courses/${tp.subject}/${tp.grade}`;

  return (
    <div className="no-tabs">
      <TopBar title={tp.name} sub={`${tp.gradeLabel} · ${tp.path ? tp.pathTitle || unitLabel(tp.unit) : unitLabel(tp.unit)}`} back={back} />
      <main className="page with-bar">
        <div className="row" style={{ gap: 6 }}>
          <span className="chip">
            <SubjectIcon id={tp.subject} size={14} /> {tp.subjectName ? `${tp.subjectName} · ` : ""}{tp.gradeLabel}
          </span>
          {tp.domain && <span className="chip">{tp.domain}</span>}
          {tp.path && (
            <span className="chip accent">
              <Sparkles size={14} aria-hidden="true" /> {t("courses.paths")}
            </span>
          )}
        </div>
        <h1>{tp.name}</h1>

        <section className="card row between">
          <div className="stack tight" style={{ gap: 2 }}>
            <span className="label">{t("topic.myLevel")}</span>
            <span className="small muted">
              {tp.state?.attempts ? t("topic.attempts", { n: tp.state.attempts, c: tp.state.correct ?? 0 }) : t("topic.notYet")}
              {tp.state?.due ? t("topic.due") : ""}
            </span>
          </div>
          <Mastery n={tp.state?.stars ?? 0} />
        </section>

        {tp.summary && (
          <section className="card stack">
            <h2>{t("topic.summary")}</h2>
            <p className="soft">{tp.summary}</p>
          </section>
        )}
        {tp.goals.length > 0 && (
          <section className="card stack">
            <h2>{t("topic.goals")}</h2>
            <ul style={{ margin: 0, paddingLeft: "1.2em" }} className="soft">
              {tp.goals.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </section>
        )}

        {weakPre.length > 0 && <div className="notice">{t("topic.weakPre")}</div>}

        <div className="stack">
          {tp.questionCount > 0 ? (
            <Link className="btn primary lg block" to={`/learn/${cid}/practice/${tp.id}`}>
              {t("topic.practice")}
            </Link>
          ) : (
            <div className="card small soft">{t("topic.noQuestions")}</div>
          )}
          <button className="btn lg block" onClick={() => setTutor("explain")}>
            <Lightbulb size={18} aria-hidden="true" /> {t("topic.explain")}
          </button>
        </div>

        {tp.prerequisites.length > 0 && (
          <section className="stack">
            <h2>{t("topic.pre")}</h2>
            <div className="card flush">
              <div className="rows">
                {tp.prerequisites.map((p) => (
                  <Link key={p.id} className="r" to={`/learn/${cid}/topic/${p.id}`}>
                    <div className="grow">
                      <div>{p.name}</div>
                      <div className="xsmall muted">
                        {p.gradeLabel} · {p.strength === "soft" ? t("topic.soft") : t("topic.hard")}
                      </div>
                    </div>
                    <Mastery n={p.stars ?? 0} />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}
        {tp.next.length > 0 && (
          <section className="stack">
            <h2>{t("topic.next")}</h2>
            <div className="row" style={{ gap: 8 }}>
              {tp.next.slice(0, 8).map((n) => (
                <Link key={n.id} to={`/learn/${cid}/topic/${n.id}`} className="chip" style={{ minHeight: 32 }}>
                  {n.name}
                </Link>
              ))}
            </div>
          </section>
        )}
        {tp.path && <p className="xsmall muted">{t("topic.aiMade")}</p>}
      </main>
      {!tutor && (
        <button className="btn primary tutor-fab round" onClick={() => setTutor("chat")}>
          <MessageSquare size={18} aria-hidden="true" /> {t("topic.ask")}
        </button>
      )}
      {tutor && (
        <TutorPanel cid={cid} topicId={tp.id} topicName={tp.name} start={tutor === "explain" ? { mode: "explain" } : null}
          onClose={() => setTutor(null)} />
      )}
    </div>
  );
}
