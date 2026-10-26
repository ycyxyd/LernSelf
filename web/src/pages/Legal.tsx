import type { ReactNode } from "react";
import { Footer, Loading, TopBar } from "../components/ui";
import { session } from "../lib/api";
import { useMeta } from "../lib/meta";
import { isNative } from "../lib/native";

/** 外部链接。App 里只有输入过家长 PIN 才能点开（应用商店儿童类目要求的“家长门”），否则只显示地址。 */
function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  if (isNative && !session.parent) {
    return (
      <span title={href}>
        {children} <span className="muted tiny">（{href}）</span>
      </span>
    );
  }
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

const SOFTWARE = [
  { name: "DeepTutor（可选的 AI 辅导服务，独立部署，通过接口调用）", license: "Apache-2.0", by: "HKUDS, The University of Hong Kong", url: "https://github.com/HKUDS/DeepTutor" },
  { name: "React / React DOM", license: "MIT", by: "Meta Platforms, Inc.", url: "https://github.com/facebook/react" },
  { name: "React Router", license: "MIT", by: "Remix Software Inc.", url: "https://github.com/remix-run/react-router" },
  { name: "DOMPurify", license: "Apache-2.0 或 MPL-2.0", by: "Cure53", url: "https://github.com/cure53/DOMPurify" },
  { name: "Capacitor（App 外壳）", license: "MIT", by: "Ionic", url: "https://github.com/ionic-team/capacitor" },
  { name: "FastAPI", license: "MIT", by: "Sebastián Ramírez", url: "https://github.com/fastapi/fastapi" },
  { name: "Uvicorn", license: "BSD-3-Clause", by: "Encode OSS", url: "https://github.com/encode/uvicorn" },
  { name: "HTTPX", license: "BSD-3-Clause", by: "Encode OSS", url: "https://github.com/encode/httpx" },
  { name: "websockets", license: "BSD-3-Clause", by: "Aymeric Augustin", url: "https://github.com/python-websockets/websockets" },
  { name: "Pydantic", license: "MIT", by: "Pydantic Services Inc.", url: "https://github.com/pydantic/pydantic" },
  { name: "MCP Python SDK", license: "MIT", by: "Anthropic, PBC", url: "https://github.com/modelcontextprotocol/python-sdk" },
];

const REVIEW: Record<string, string> = {
  "ai-draft": "AI 生成的初稿，未经教师审核",
  "author-checked": "作者已核对",
  "teacher-reviewed": "教师已审核",
};

export function About() {
  const { meta } = useMeta();
  return (
    <>
      <TopBar title="关于与许可" back />
      <main className="page prose">
        <h1>关于 LernSelf</h1>
        <p>
          LernSelf 把课程知识图谱、自适应摸底诊断、掌握度追踪和 AI 辅导放在一起，让孩子按自己的节奏自学。
          摸底时答错一题，系统会沿着先修关系往回找，直到找到真正卡住的那个知识点。
        </p>
        {!meta && <Loading />}
        {meta && (
          <>
            <p>
              当前运行模式：<b>{meta.commercialMode ? "商用模式（只加载允许商用的内容）" : "非商用模式"}</b>
              {" · "}AI 辅导：<b>{meta.tutorBackend}</b>
            </p>
            <h2>学习内容的来源和许可</h2>
            {meta.packs.map((p) => (
              <div key={p.id} className="card soft" style={{ marginBottom: 12 }}>
                <h3>{p.name}</h3>
                <div className="tiny">
                  许可：
                  {p.license.url ? (
                    <ExtLink href={p.license.url}>
                      {p.license.spdx}
                    </ExtLink>
                  ) : (
                    p.license.spdx
                  )}
                  {" · "}
                  {p.license.commercial ? "允许商用" : "仅限非商业用途"}
                  {" · "}
                  {REVIEW[p.review_status] ?? p.review_status}
                </div>
                <p className="tiny" style={{ marginTop: 6 }}>
                  {p.license.attribution}
                </p>
                {p.license.source && (
                  <p className="tiny">
                    原始来源：
                    <ExtLink href={p.license.source}>
                      {p.license.source}
                    </ExtLink>
                    {" · 版本 "}
                    {p.version}
                  </p>
                )}
                {!p.license.commercial && (
                  <p className="tiny muted">
                    本内容按原样提供，不附带任何保证（见许可协议第 5 节）。LernSelf 把原始数据转换成了自己的内容包格式
                    （字段改名、按年级和单元重新组织），没有改动题目和知识点的内容。
                  </p>
                )}
              </div>
            ))}
            {meta.blockedPacks.length > 0 && (
              <div className="notice tiny">
                商用模式下没有加载：{meta.blockedPacks.map((b) => `${b.name}（${b.license}）`).join("、")}。
              </div>
            )}
          </>
        )}
        <h2>软件组件</h2>
        <table className="table">
          <thead>
            <tr>
              <th>组件</th>
              <th>许可</th>
            </tr>
          </thead>
          <tbody>
            {SOFTWARE.map((s) => (
              <tr key={s.name}>
                <td>
                  <ExtLink href={s.url}>
                    {s.name}
                  </ExtLink>
                  <div className="tiny muted">{s.by}</div>
                </td>
                <td>{s.license}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="tiny muted" style={{ marginTop: 10 }}>
          DeepTutor 是独立的开源项目，LernSelf 与 HKUDS 没有隶属或背书关系。各组件的完整许可文本见源代码中的 NOTICE 文件。
        </p>
        <h2>关于 AI 小助手「小灯」</h2>
        <p>
          小灯是 AI，不是真人老师，回答可能出错。它只聊学习，不会索要个人信息，孩子说出电话、住址等信息时会被拦下并提醒。
          所有对话家长都能在家长中心看到。家长可以随时关掉 AI 辅导。
        </p>
      </main>
      <Footer />
    </>
  );
}

export function Privacy() {
  const { meta } = useMeta();
  const op = meta?.operator;
  return (
    <>
      <TopBar title="隐私说明" back />
      <main className="page prose">
        <h1>隐私说明</h1>
        <p className="notice tiny">
          这是隐私说明的中文模板。正式上线前，运营方需要根据实际部署补全信息，并请律师审核德语正式版本（Datenschutzerklärung）。
        </p>
        <h2>1. 负责方</h2>
        <p>
          {op?.name || "（运营方名称未配置）"}
          <br />
          {op?.address || "（地址未配置）"}
          <br />
          {op?.email || "（联系邮箱未配置）"}
        </p>
        <h2>2. 我们保存哪些数据</h2>
        <ul>
          <li>家长账号：邮箱、加密后的密码和家长 PIN、同意隐私说明的时间。</li>
          <li>孩子档案：昵称（不需要真实姓名）、头像编号、年级、家长设置的学习规则。</li>
          <li>学习记录：每道题的作答和对错、各知识点的掌握度、摸底诊断的过程和结果、学习时长。</li>
          <li>AI 对话：孩子和小灯的对话内容，保存 {meta?.tutorLogDays ?? 90} 天后自动删除，供家长查看。</li>
          <li>技术数据：为了防止暴力破解，服务器在内存里短时间记录登录请求的 IP 地址，不写入数据库。</li>
        </ul>
        <h2>3. 用途和法律依据</h2>
        <p>
          数据只用于给孩子提供学习服务、生成家长报告和保障安全（DSGVO 第 6 条第 1 款 b 项）。孩子未满 16 岁，所以由家长代为同意
          （DSGVO 第 6 条第 1 款 a 项、第 8 条）。不做广告，不做用户画像，不卖数据，不接第三方统计工具。
        </p>
        <h2>4. AI 辅导</h2>
        <p>
          家长打开 AI 辅导后，孩子的提问、当前知识点和题目会发给运营方配置的 AI 服务处理
          （当前：{meta?.tutorBackend ?? "未知"}）。发送前会过滤电话、邮箱、住址等个人信息。不会发送孩子的昵称、账号或学习记录。
          家长可以随时在家长中心关掉 AI 辅导，关掉以后不再向 AI 服务发送任何内容。
        </p>
        <h2>5. 保存期限</h2>
        <p>数据保存到家长删除孩子档案或家长账号为止。AI 对话记录 {meta?.tutorLogDays ?? 90} 天后自动删除。</p>
        <h2>6. 您的权利</h2>
        <p>
          您可以随时在家长中心导出全部数据（DSGVO 第 15、20 条），修改孩子档案（第 16 条），删除档案或整个账号（第 17 条），
          撤回同意（第 7 条第 3 款）。您也有权向数据保护监管机构投诉（第 77 条）。
        </p>
      </main>
      <Footer />
    </>
  );
}

export function Imprint() {
  const { meta } = useMeta();
  const op = meta?.operator;
  const missing = !op?.name || !op?.address || !op?.email;
  return (
    <>
      <TopBar title="Impressum" back />
      <main className="page prose">
        <h1>Impressum</h1>
        {missing && (
          <p className="notice tiny">
            运营方信息还没有配置。部署时请设置 OPERATOR_NAME、OPERATOR_ADDRESS、OPERATOR_EMAIL（§ 5 DDG 要求）。
          </p>
        )}
        <p>
          <b>Angaben gemäß § 5 DDG</b>
          <br />
          {op?.name || "—"}
          <br />
          {op?.address || "—"}
        </p>
        <p>
          <b>Kontakt</b>
          <br />
          E-Mail: {op?.email || "—"}
        </p>
      </main>
      <Footer />
    </>
  );
}
