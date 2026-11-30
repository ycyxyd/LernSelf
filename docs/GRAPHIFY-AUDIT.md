# LernSelf Graphify 审计记录

日期：2026-11-29

## 范围

- 使用 Graphify `0.9.123`，项目级 Codex 集成安装在 `.codex/`，入口说明写入 `AGENTS.md`。
- 采用 `graphify extract . --code-only --no-cluster --out .`：只在本机解析代码，不把文档、PDF、图片发送给外部 AI 后端。
- 代码图覆盖 183 个代码文件；仓库中另有 135 个非代码文件（12 个文档、123 张图片）被代码模式跳过。依赖目录、构建产物和签名材料不纳入源码审计。

## 产物

- `graphify-out/graph.json`：节点和边数据。
- `graphify-out/graph.html`：可交互关系图。
- `graphify-out/GRAPH_TREE.html`：按目录展开的树图。
- `graphify-out/CALLFLOW.html`：调用流程图页面。
- `graphify-out/graph.svg`：静态图。
- `graphify-out/GRAPH_REPORT.md`：社区、核心节点和调用关系报告。

## 图谱摘要

- 1,662 个节点，4,207 条有向边，85 个社区。
- 未检测到导入环。
- 核心连接点：`server/lernself/api.py:create_app`、`server/lernself/store.py:Store`、`server/lernself/content.py:ContentStore`、前端 `web/src/App.tsx:App`。
- 图谱诊断发现 1 个自环，以及 216 组同一端点之间存在多种关系。这是关系抽取的多关系压缩提示，不等同于运行时错误；没有发现缺失端点、悬空端点或外部引用。

## 已验证

- 后端：`cd server && python -m pytest -q` → 88 passed。
- 前端：`cd web && npm run build` → TypeScript 构建和 Vite 生产构建通过。
- 真实启动：`TUTOR_BACKEND=offline LERNSELF_COMMERCIAL=true python -m lernself` 后请求 `/api/meta` 成功；商用模式返回原创数学包和可商用英语词汇包，没有加载 `cn-taxonomy`。
- `git diff --check` 通过。

## 需要处理的问题

1. **中国版商业化仍被许可阻塞。** `editions/cn/packs/cn-taxonomy` 仍是 CC BY-NC 4.0。商业 App、订阅、广告或收费课程引流前，需要作者书面授权，或完全独立重建内容。当前商用开关会阻止它加载。
2. **真实 AI 服务尚未在本机验证。** 当前只验证了离线模式和测试中的协议替身；真实 Anthropic API、DeepTutor 容器、MCP 反向查询仍需要可用配置和凭据后做联调。
3. **Graphify 对部分 Gradle 文件解析不完整。** `mobile/android/app/build.gradle`、`mobile/android/app/capacitor.build.gradle`、`mobile/android/build.gradle` 被报告为语法错误；这是 Graphify 解析器对 Gradle DSL 的支持问题，不能作为 Gradle 构建失败结论。另有 24 个数据型或小程序 JS 文件没有可抽取符号，属于解析覆盖限制。
4. **仓库已有两处未提交 Android 修改。** `mobile/android/app/capacitor.build.gradle` 和 `mobile/android/capacitor.settings.gradle` 在本次工作前已经处于修改状态；本次没有覆盖或回退它们。
5. **发布前仍需要运营方信息和法律审核。** `deploy/.env` 中的运营方信息、隐私说明、儿童数据处理协议、模型服务商条款和商店审核账号必须由发布主体补齐并复核。

## 后续研发入口

- 拿到 `cn-math-taxonomy` 商业授权后，补充授权文件并重新导入中国内容包。
- 准备好 Anthropic API 或 DeepTutor 测试环境后，执行真实流式辅导、学习路径生成和 MCP 课程查询联调。
- 在确认 Android 两处现有修改用途后，再进行正式签名构建和商店发布验证。

Graphify 的 AST 缓存已加入 `.gitignore`，图表、图谱 JSON 和审计报告仍保留为可审阅产物。
