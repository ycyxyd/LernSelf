# LernSelf：给 AI 编程助手的说明

自学 App（德语、英语、中文），后端 FastAPI（`server/`），前端 React（`web/`），Capacitor 打包（`mobile/`），微信小程序（`editions/cn/miniprogram`）。

## 必读文件

- [docs/RELEASE-CHECKLIST.md](docs/RELEASE-CHECKLIST.md) 商用发布检查清单。新功能和改动都要对照它
- [docs/REFACTOR-PLAN.md](docs/REFACTOR-PLAN.md) 当前重构计划和进度
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 架构
- [docs/RELEASE.md](docs/RELEASE.md) 上架步骤
- [docs/STORE.md](docs/STORE.md) 商店资料和问卷答案
- [docs/MEMBERSHIP.md](docs/MEMBERSHIP.md) 会员、优惠码、Stripe
- [docs/LICENSE-REVIEW.md](docs/LICENSE-REVIEW.md) 许可（cn-math-taxonomy 不能商用）
- [AGENTS.md](AGENTS.md) graphify 知识图谱用法

## 规则

- 提交前：`cd server && python -m pytest -q`，`cd web && npx tsc --noEmit -p . && npm run build`
- 界面文字三语齐全（`web/src/i18n/de.ts`、`en.ts`、`zh.ts`）
- 密钥只放 `deploy/.env`，不进 Git
- 面向儿童：不加广告、分析或追踪 SDK；外部链接放在家长 PIN 后面
- 文案简短直接，不用破折号
