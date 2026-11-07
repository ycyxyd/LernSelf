import { ChevronRight, Lock } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PinPad } from "../components/PinPad";
import { Avatar, ErrorBox, Footer, Loading, useLoad } from "../components/ui";
import { api, session } from "../lib/api";
import { gradeLabel, useMeta } from "../lib/meta";

export function Profiles() {
  const nav = useNavigate();
  const { meta } = useMeta();
  const { data, error, loading, reload } = useLoad(() => api.family(), []);
  const [pin, setPin] = useState(false);

  function goParent() {
    if (!data?.hasPin) return nav("/setup-pin");
    if (session.parent) return nav("/parent");
    setPin(true);
  }

  return (
    <>
      <main className="page narrow">
        <div className="row nowrap" style={{ gap: 10 }}>
          <span className="brand-mark">L</span>
          <b style={{ fontSize: "1.0625rem" }}>LernSelf</b>
        </div>
        <div className="page-head">
          <h1>谁在学习？</h1>
          <p className="soft small">选择学习者，进入今天的学习计划。</p>
        </div>
        {loading && <Loading />}
        {!!error && <ErrorBox error={error} onRetry={reload} />}
        {data && (
          <div className="stack">
            {data.children.map((c) => (
              <button
                key={c.id}
                className="list-row"
                onClick={() => {
                  session.childId = c.id;
                  nav(`/learn/${c.id}`);
                }}
              >
                <Avatar i={c.avatar} name={c.nickname} />
                <div className="grow">
                  <div className="title">{c.nickname}</div>
                  <div className="meta">{gradeLabel(meta, c.grade)}</div>
                </div>
                <ChevronRight size={18} className="chev" aria-hidden="true" />
              </button>
            ))}
            {data.children.length === 0 && (
              <div className="card stack">
                <p className="soft">还没有学习者。请家长先添加孩子的档案。</p>
                <button className="btn primary" onClick={goParent}>
                  添加孩子
                </button>
              </div>
            )}
          </div>
        )}
        <button className="list-row" onClick={goParent}>
          <span className="icon-box">
            <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="grow">
            <div className="title">家长中心</div>
            <div className="meta">学习报告、学习规则、账号设置</div>
          </div>
          <ChevronRight size={18} className="chev" aria-hidden="true" />
        </button>
      </main>
      <Footer />
      {pin && (
        <PinPad
          onClose={() => setPin(false)}
          onOk={() => {
            setPin(false);
            nav("/parent");
          }}
        />
      )}
    </>
  );
}
