import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PinPad } from "../components/PinPad";
import { Avatar, ErrorBox, Footer, Loading, Mascot, useLoad } from "../components/ui";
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
      <main className="page narrow" style={{ paddingTop: "calc(24px + env(safe-area-inset-top))" }}>
        <div className="center">
          <Mascot size={84} mood="cheer" />
          <h1 style={{ marginTop: 8 }}>今天谁来学习？</h1>
        </div>
        {loading && <Loading />}
        {!!error && <ErrorBox error={error} onRetry={reload} />}
        {data && (
          <>
            <div className="grid small" style={{ marginTop: 16 }}>
              {data.children.map((c) => (
                <button
                  key={c.id}
                  className="card tap center"
                  onClick={() => {
                    session.childId = c.id;
                    nav(`/learn/${c.id}`);
                  }}
                >
                  <Avatar i={c.avatar} size="lg" />
                  <h2 style={{ margin: "10px 0 2px" }}>{c.nickname}</h2>
                  <div className="muted tiny">{gradeLabel(meta, c.grade)}</div>
                </button>
              ))}
            </div>
            {data.children.length === 0 && (
              <div className="card soft center" style={{ marginTop: 16 }}>
                <p>还没有孩子的学习档案。请家长先添加一个。</p>
                <button className="btn primary" onClick={goParent}>
                  添加孩子
                </button>
              </div>
            )}
          </>
        )}
        <div className="center" style={{ marginTop: 28 }}>
          <button className="btn" onClick={goParent}>
            🔒 家长中心
          </button>
        </div>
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
