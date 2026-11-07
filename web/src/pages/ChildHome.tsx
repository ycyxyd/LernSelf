import { BookOpen, ChevronRight, CircleAlert, CirclePlus, Clock, RefreshCw, type LucideIcon } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { Avatar, ChildShell, ErrorBox, Footer, Loading, SUBJECT_ICON, greeting, todayLabel, useLoad } from "../components/ui";
import { api } from "../lib/api";
import type { Home, PlanItem } from "../lib/types";

const KIND: Record<PlanItem["kind"], { icon: LucideIcon; label: string; tone: string }> = {
  review: { icon: RefreshCw, label: "复习", tone: "good" },
  fix: { icon: CircleAlert, label: "补漏", tone: "warn" },
  new: { icon: CirclePlus, label: "新内容", tone: "" },
};

const SUBJECT_NAME: Record<string, string> = { math: "数学", chinese: "语文", english: "英语", physics: "物理" };

export function ChildHome() {
  const { cid = "" } = useParams();
  const { data, error, loading, reload } = useLoad(() => api.home(cid), [cid]);

  return (
    <ChildShell cid={cid}>
      <main className="page">
        {loading && !data && <Loading />}
        {!!error && !data && <ErrorBox error={error} onRetry={reload} />}
        {data && <HomeBody cid={cid} data={data} />}
      </main>
      <Footer />
    </ChildShell>
  );
}

function HomeBody({ cid, data }: { cid: string; data: Home }) {
  const timeUp = data.dailyMinutes > 0 && data.minutesToday >= data.dailyMinutes;
  const undiagnosed = data.subjects.filter((s) => !data.diagnosed.includes(s.id));
  const acc = data.todayCount ? Math.round((data.todayCorrect / data.todayCount) * 100) : null;
  const progress = data.dailyMinutes > 0
    ? { label: `已学 ${data.minutesToday} / ${data.dailyMinutes} 分钟`, pct: (data.minutesToday / data.dailyMinutes) * 100 }
    : { label: `已做 ${data.todayCount} / ${data.dailyGoal} 题`, pct: (data.todayCount / Math.max(1, data.dailyGoal)) * 100 };
  const v = data.vocab;
  const vocabLeft = v ? v.newLeft + v.dueLeft : 0;

  function planHref(p: PlanItem) {
    if (p.kind === "new") return `/learn/${cid}/topic/${p.topic}`;
    return `/learn/${cid}/practice/${p.topic}${p.kind === "review" ? "?ctx=review" : ""}`;
  }

  return (
    <>
      <div className="row between nowrap">
        <div className="page-head">
          <span className="eyebrow">{todayLabel()}</span>
          <h1>
            {greeting()}，{data.child.nickname}
          </h1>
        </div>
        <Link to={`/learn/${cid}/me`} aria-label="我的">
          <Avatar i={data.child.avatar} name={data.child.nickname} />
        </Link>
      </div>

      <section className="card stack loose" aria-label="今日进度">
        <div className="section-title">
          <h2>今日进度</h2>
          <span className="small soft">{progress.label}</span>
        </div>
        <div className="bar">
          <i style={{ width: `${Math.min(100, progress.pct)}%` }} />
        </div>
        <div className="grid stats3">
          <div className="stat">
            <b>{data.streak} 天</b>
            <span>连续学习</span>
          </div>
          <div className="stat">
            <b>{acc === null ? "暂无" : `${acc}%`}</b>
            <span>今日正确率</span>
          </div>
          <div className="stat">
            <b>{data.mastered}</b>
            <span>已掌握知识点</span>
          </div>
        </div>
      </section>

      {timeUp ? (
        <div className="notice info" role="status">
          <Clock size={18} aria-hidden="true" />
          <div>今天的学习时间已用完，明天再继续。</div>
        </div>
      ) : (
        <section className="stack" aria-label="今日计划">
          <h2>今日计划</h2>
          {v && (
            <Link className="list-row" to={`/learn/${cid}/words`}>
              <span className="icon-box accent">
                <BookOpen size={20} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div className="grow">
                <div className="title">每日单词</div>
                <div className="meta">
                  {vocabLeft ? `新词 ${v.newLeft} · 复习 ${v.dueLeft} · ${v.book}` : `今天已完成 · ${v.book}`}
                </div>
              </div>
              {vocabLeft ? <span className="chip accent">待完成</span> : <span className="chip good">已完成</span>}
            </Link>
          )}
          {data.plan.map((p) => {
            const K = KIND[p.kind];
            return (
              <Link key={p.topic} className="list-row" to={planHref(p)}>
                <span className={`icon-box ${K.tone}`}>
                  <K.icon size={20} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div className="grow">
                  <div className="title">
                    {K.label} · {p.name}
                  </div>
                  <div className="meta">
                    {SUBJECT_NAME[p.subject] ?? p.subject} {p.gradeLabel} · {p.why}
                  </div>
                </div>
                <ChevronRight size={18} className="chev" aria-hidden="true" />
              </Link>
            );
          })}
          {data.plan.length === 0 && !v && (
            <div className="card soft small">
              {undiagnosed.length ? "先做一次摸底测评，系统会据此安排学习计划。" : "本册内容已基本学完，可以在课程里挑选新的知识点。"}
            </div>
          )}
        </section>
      )}

      {!timeUp && undiagnosed.length > 0 && (
        <section className="card dark row nowrap">
          <div className="grow stack tight" style={{ gap: 4 }}>
            <h2>{undiagnosed[0].name}摸底测评</h2>
            <span className="sub small">约 15 题，找出需要补的知识点</span>
          </div>
          <Link className="btn light" to={`/learn/${cid}/diagnose?subject=${undiagnosed[0].id}`}>
            开始
          </Link>
        </section>
      )}

      <section className="stack" aria-label="课程进度">
        <div className="section-title">
          <h2>课程进度</h2>
          <Link className="small" to={`/learn/${cid}/courses`}>
            全部课程
          </Link>
        </div>
        <div className="card flush">
          <div className="rows">
            {data.subjects.map((s) => {
              const I = SUBJECT_ICON[s.id];
              const pct = s.gradeTopics ? Math.round((s.gradeMastered / s.gradeTopics) * 100) : 0;
              const g = s.grades.some((x) => x.grade === data.child.grade) ? data.child.grade : s.grades[0]?.grade;
              return (
                <Link key={s.id} className="r" to={`/learn/${cid}/courses/${s.id}/${g}`}>
                  {I && <I size={18} strokeWidth={1.8} aria-hidden="true" />}
                  <div className="grow stack tight" style={{ gap: 6 }}>
                    <div className="row between">
                      <span>{s.name}</span>
                      <span className="small muted">
                        {s.gradeTopics ? `本年级 ${s.gradeMastered} / ${s.gradeTopics}` : "本年级暂无内容"}
                      </span>
                    </div>
                    <div className="bar thin">
                      <i style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
