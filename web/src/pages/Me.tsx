import { ChevronRight, ClipboardCheck, FileText, Lock, Scale, Server, Users } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PinPad } from "../components/PinPad";
import { Avatar, ChildShell, ErrorBox, Footer, Loading, useLoad } from "../components/ui";
import { api, session } from "../lib/api";

export function Me() {
  const { cid = "" } = useParams();
  const nav = useNavigate();
  const home = useLoad(() => api.home(cid), [cid]);
  const [pin, setPin] = useState(false);

  const rows = [
    { to: "/", icon: Users, title: "切换学习者", meta: "选择其他孩子的档案" },
    { to: `/learn/${cid}/diagnose`, icon: ClipboardCheck, title: "摸底测评", meta: "开始新的测评或查看以前的结果" },
  ];
  const info = [
    { to: "/about", icon: Scale, title: "关于与许可" },
    { to: "/privacy", icon: FileText, title: "隐私说明" },
    { to: "/server", icon: Server, title: "服务器设置" },
  ];

  return (
    <ChildShell cid={cid}>
      <main className="page">
        <h1>我的</h1>
        {home.loading && !home.data && <Loading />}
        {!!home.error && <ErrorBox error={home.error} onRetry={home.reload} />}
        {home.data && (
          <section className="card row nowrap">
            <Avatar i={home.data.child.avatar} name={home.data.child.nickname} size="lg" />
            <div className="grow">
              <h2>{home.data.child.nickname}</h2>
              <div className="small soft">
                {home.data.gradeLabel} · 连续学习 {home.data.streak} 天
              </div>
            </div>
          </section>
        )}
        <div className="stack">
          {rows.map((r) => (
            <Link key={r.title} className="list-row" to={r.to}>
              <span className="icon-box">
                <r.icon size={20} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div className="grow">
                <div className="title">{r.title}</div>
                <div className="meta">{r.meta}</div>
              </div>
              <ChevronRight size={18} className="chev" aria-hidden="true" />
            </Link>
          ))}
          <button className="list-row" onClick={() => (session.parent ? nav("/parent") : setPin(true))}>
            <span className="icon-box">
              <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div className="grow">
              <div className="title">家长中心</div>
              <div className="meta">需要家长 PIN</div>
            </div>
            <ChevronRight size={18} className="chev" aria-hidden="true" />
          </button>
        </div>
        <section className="card flush">
          <div className="rows">
            {info.map((r) => (
              <Link key={r.title} className="r" to={r.to}>
                <r.icon size={18} strokeWidth={1.8} aria-hidden="true" />
                <span className="grow">{r.title}</span>
                <ChevronRight size={18} className="chev" aria-hidden="true" style={{ color: "var(--muted-icon)" }} />
              </Link>
            ))}
          </div>
        </section>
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
    </ChildShell>
  );
}
