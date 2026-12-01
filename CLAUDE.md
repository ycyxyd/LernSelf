# LernSelf：给 AI 编程助手的说明

自学 App（德语、英语、中文），后端 FastAPI（`server/`），前端 React（`web/`），Capacitor 打包（`mobile/`），微信小程序（`editions/cn/miniprogram`）。

## 核心（不可更换）

LernSelf 建立在两个 GitHub 项目之上，这两个不能换掉，也不能用别的项目代替：

1. **cn-math-taxonomy**（https://github.com/xiaoyang111222/cn-math-taxonomy）：知识图谱、先修关系、题库和诊断思路。数学内容以它为准。导入工具 `tools/import_cn_taxonomy.py`，内容包在 `editions/cn/packs/cn-taxonomy`。`content/packs/lernself-mathe` 只在商用模式下拿不到它时作替补（`fallback: true`）。
2. **DeepTutor**（https://github.com/HKUDS/DeepTutor）：AI 辅导。通过它的 WebSocket 接口 `/ws` 调用（`TUTOR_BACKEND=deeptutor`），LernSelf 把课程图谱作为 MCP 服务 `/mcp` 提供给它。不复制它的代码。

许可：cn-math-taxonomy 是 CC BY-NC 4.0。商用模式（`LERNSELF_COMMERCIAL=true`）下服务器不加载它，拿到作者书面授权后用 `tools/import_cn_taxonomy.py --commercial-license <授权文件>` 重新导入。这道检查不能删。DeepTutor 是 Apache-2.0。详见 [docs/LICENSE-REVIEW.md](docs/LICENSE-REVIEW.md)。

本地开发：`tools/start-local.ps1` 同时加载 `content/packs` 和 `editions/cn/packs`（`LERNSELF_PACKS_DIR` 可以用 `;` 或 `:` 分隔多个目录），并接上本机的 Mailpit。

## 必读文件

- [docs/RELEASE-CHECKLIST.md](docs/RELEASE-CHECKLIST.md) 商用发布检查清单。新功能和改动都要对照它
- [docs/REFACTOR-PLAN.md](docs/REFACTOR-PLAN.md) 当前重构计划和进度
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 架构
- [docs/RELEASE.md](docs/RELEASE.md) 上架步骤
- [docs/STORE.md](docs/STORE.md) 商店资料和问卷答案
- [docs/MEMBERSHIP.md](docs/MEMBERSHIP.md) 会员、优惠码、Stripe
- [docs/MAIL.md](docs/MAIL.md) 邮件：开发用 Mailpit，上线用 Brevo 或服务器自带邮件
- [docs/LICENSE-REVIEW.md](docs/LICENSE-REVIEW.md) 许可（cn-math-taxonomy 不能商用）
- [AGENTS.md](AGENTS.md) graphify 知识图谱用法

## 规则

- 提交前：`cd server && python -m pytest -q`，`cd web && npx tsc --noEmit -p . && npm run build`
- 界面文字三语齐全（`web/src/i18n/de.ts`、`en.ts`、`zh.ts`）
- 密钥只放 `deploy/.env`，不进 Git
- 面向儿童：不加广告、分析或追踪 SDK；外部链接放在家长 PIN 后面
- 文案简短直接，不用破折号
