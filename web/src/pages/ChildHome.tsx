import { Link, useNavigate, useParams } from "react-router-dom";
import { Avatar, ErrorBox, Footer, Loading, Mascot, Stars, SUBJECT_ICON, TopBar, useLoad } from "../components/ui";
import { api } from "../lib/api";
import type { PlanItem } from "../lib/types";

const KIND: Record<PlanItem["kind"], { icon: string; label: string; bg: string }> = {
  review: { icon: "🔁", label: "复习", bg: "var(--good-bg)" },
  fix: { icon: "🧩", label: "补一补", bg: "var(--warn-bg)" },
  new: { icon: "🌱", label: "新内容", bg: "color-mix(in srgb, var(--sky) 18%, var(--surface))" },
};

function greeting(): string {
  const h = new Date().getHours();
  if (h < 11) return "早上好";
  if (h < 14) return "中午好";
  if (h < 18) return "下午好";
  return "晚上好";
}

export function ChildHome() {
  const { cid = "" } = useParams();
  const nav = useNavigate();
  const { data, error, loading, reload } = useLoad(() => api.home(cid), [cid]);

  if (loading && !data) return <Loading />;
  if (error && !data)
    return (
      <main className="page">
        <ErrorBox error={error} onRetry={reload} />
      </main>
    );
  if (!data) return null;

  const goalPct = Math.min(100, Math.round((data.todayCount / Math.max(1, data.dailyGoal)) * 100));
  const timeUp = data.dailyMinutes > 0 && data.minutesToday >= data.dailyMinutes;
  const undiagnosed = data.subjects.filter((s) => !data.diagnosed.includes(s.id));

  function openPlan(p: PlanItem) {
    if (p.kind === "new") nav(`/learn/${cid}/topic/${p.topic}`);
    else nav(`/learn/${cid}/practice/${p.topic}${p.kind === "review" ? "?ctx=review" : ""}`);
  }

  return (
    <>
      <TopBar
        title={
          <span className="row" style={{ flexWrap: "nowrap" }}>
            <Avatar i={data.child.avatar} size="sm" />
            <span>{data.child.nickname}</span>
          </span>
        }
        right={
          <Link className="btn ghost" to="/">
            换人
          </Link>
        }
      />
      <main className="page">
        <div className="hero">
          <Mascot size={72} mood={goalPct >= 100 ? "cheer" : "happy"} />
          <div>
            <h1>
              {greeting()}，{data.child.nickname}！
            </h1>
            <div className="muted">
              {data.gradeLabel} ·{" "}
              {goalPct >= 100 ? "今天的目标完成啦，真棒！" : `今天的目标：做 ${data.dailyGoal} 道题`}
            </div>
          </div>
        </div>

        <div className="card" style={{ marginTop: 16 }}>
          <div className="row between" style={{ gap: 18 }}>
            <div className="stat">
              <b>🔥 {data.streak}</b>
              <span>连续学习天数</span>
            </div>
            <div className="stat">
              <b>⭐ {data.stars}</b>
              <span>星星</span>
            </div>
            <div className="stat">
              <b>🏅 {data.mastered}</b>
              <span>掌握的知识点</span>
            </div>
            <div className="stat" style={{ minWidth: 150, flex: 1 }}>
              <b>
                {data.todayCount}/{data.dailyGoal}
              </b>
              <span>今天做的题（对 {data.todayCorrect} 道）</span>
              <div className="bar" style={{ width: "100%", marginTop: 4 }}>
                <i style={{ width: `${goalPct}%` }} />
              </div>
            </div>
          </div>
          {data.dailyMinutes > 0 && (
            <div className="muted tiny" style={{ marginTop: 10 }}>
              今天学了 {data.minutesToday} 分钟，家长设定每天最多 {data.dailyMinutes} 分钟
            </div>
          )}
        </div>

        {timeUp ? (
          <div className="notice" style={{ marginTop: 16 }}>
            <h3>今天的学习时间用完啦 🌙</h3>
            <p style={{ margin: 0 }}>休息一下眼睛，出去玩一玩，明天再来！</p>
          </div>
        ) : (
          <>
            <section className="section">
              <h2>今天的任务</h2>
              {data.plan.length === 0 ? (
                <div className="card soft">
                  {undiagnosed.length ? "先做一个摸底小测验，小灯就知道该从哪里开始啦。" : "这一册都学得差不多了！去地图里挑战下一个吧。"}
                </div>
              ) : (
                <div className="grid">
                  {data.plan.map((p) => (
                    <button key={p.topic} className="card tap" onClick={() => openPlan(p)}>
                      <div className="plan-item">
                        <div className="plan-icon" style={{ background: KIND[p.kind].bg }}>
                          {KIND[p.kind].icon}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div className="row" style={{ gap: 6 }}>
                            <span className="chip">{KIND[p.kind].label}</span>
                            <span className="muted tiny">
                              {SUBJECT_ICON[p.subject]} {p.gradeLabel}
                            </span>
                          </div>
                          <h3 style={{ margin: "6px 0 2px" }}>{p.name}</h3>
                          <div className="row between">
                            <span className="muted tiny">{p.why}</span>
                            <Stars n={p.stars} />
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {undiagnosed.length > 0 && (
              <section className="section">
                <div className="card soft row" style={{ alignItems: "center" }}>
                  <div style={{ fontSize: "2.2rem" }}>🔍</div>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <h3 style={{ margin: 0 }}>摸底小测验</h3>
                    <div className="muted tiny">
                      十几道题，帮你找到{undiagnosed.map((s) => s.name).join("、")}里还不牢的地方。
                    </div>
                  </div>
                  <Link className="btn primary" to={`/learn/${cid}/diagnose?subject=${undiagnosed[0].id}`}>
                    开始摸底
                  </Link>
                </div>
              </section>
            )}
          </>
        )}

        <section className="section">
          <h2>知识地图</h2>
          <div className="grid">
            {data.subjects.map((s) => {
              const pct = s.gradeTopics ? Math.round((s.gradeMastered / s.gradeTopics) * 100) : 0;
              const g = s.grades.some((x) => x.grade === data.child.grade) ? data.child.grade : s.grades[0]?.grade;
              return (
                <Link
                  key={s.id}
                  className={`card tap subject-card subj-${s.id}`}
                  to={`/learn/${cid}/map/${s.id}/${g}`}
                >
                  <div className="row between">
                    <h3 style={{ margin: 0 }}>
                      {SUBJECT_ICON[s.id]} {s.name}
                    </h3>
                    <span className="chip">{s.topicCount} 个知识点</span>
                  </div>
                  <div className="muted tiny" style={{ margin: "8px 0 6px" }}>
                    {s.gradeTopics ? `本年级 ${s.gradeMastered}/${s.gradeTopics} 已学会` : "本年级还没有内容，点开看看其它年级"}
                  </div>
                  <div className="bar">
                    <i style={{ width: `${pct}%`, background: "var(--subj)" }} />
                  </div>
                </Link>
              );
            })}
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <Link className="btn" to={`/learn/${cid}/diagnose`}>
              🔍 做一次摸底
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
