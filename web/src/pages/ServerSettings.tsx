import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { TopBar } from "../components/ui";
import { apiBase, customApiBase, session, setApiBase } from "../lib/api";
import { useMeta } from "../lib/meta";

/** App 版需要知道学习服务器在哪里。网页版一般和服务器同源，不用改。 */
export function ServerSettings() {
  const nav = useNavigate();
  const { reload } = useMeta();
  const [url, setUrl] = useState(customApiBase());
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function test(target: string) {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch(`${target.replace(/\/+$/, "")}/api/health`);
      const j = await r.json();
      setMsg(r.ok && j.ok ? `连接成功：${j.topics} 个知识点，${j.questions} 道题` : "服务器没有正常响应");
      return r.ok && j.ok;
    } catch {
      setMsg("无法连接这个地址");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveUrl() {
    const v = url.trim();
    if (v && !/^https?:\/\//.test(v)) return setMsg("地址要以 https:// 开头");
    if (v && !(await test(v))) return;
    const changed = v !== customApiBase();
    setApiBase(v || null);
    if (changed) session.logout();
    reload();
    nav("/welcome");
  }

  return (
    <>
      <TopBar title="服务器设置" back />
      <main className="page narrow">
        <section className="card stack loose">
          <p className="small soft">
            当前使用：<b>{apiBase() || "本站（同源）"}</b>
          </p>
          <div className="field">
            <label htmlFor="srv">学习服务器地址</label>
            <input id="srv" className="input" placeholder="https://learn.example.de" value={url}
              onChange={(e) => setUrl(e.target.value)} inputMode="url" autoCapitalize="off" autoCorrect="off" />
          </div>
          <p className="xsmall muted">留空表示使用默认地址。更换服务器后需要重新登录。</p>
          {msg && <div className="notice info">{msg}</div>}
          <div className="row end">
            <button className="btn" disabled={busy || !url.trim()} onClick={() => test(url)}>
              测试连接
            </button>
            <button className="btn primary" disabled={busy} onClick={saveUrl}>
              保存
            </button>
          </div>
        </section>
      </main>
    </>
  );
}
