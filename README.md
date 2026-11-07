# LernSelf

让孩子自己学：先做一次摸底，找出真正卡住的知识点（会一直追到低年级），然后按先修顺序一步一步补上；做错了 AI 助教先给提示，学会的内容按间隔自动复习；每天背一组英语单词。家长设置学习时长、查看报告和全部 AI 对话。

由两个开源项目融合而成：

- [cn-math-taxonomy](https://github.com/xiaoyang111222/cn-math-taxonomy)：中小学数学、语文、英语、物理知识图谱和题库（2222 个知识点，3453 条先修关系，9035 道题）。负责**学什么、按什么顺序学**。
- [DeepTutor](https://github.com/HKUDS/DeepTutor)：AI 辅导智能体平台。负责**怎么讲**。

LernSelf 自己负责孩子的学习进度、诊断、每日单词、安全和家长管控，并提供网页、Android 和 iOS 三个入口。
界面用 Claude Design 设计（画布「LernSelf 正式版界面」）。

每日单词参考了 [TypeWords](https://github.com/zyronon/TypeWords) 的功能思路（学习卡、听音拼写、按记忆曲线复习、错词本），
但没有用它的代码和数据：它的代码是 GPL-3.0，仓库里的新概念英语课文和词典释义属于第三方。
词库改用 [ECDICT](https://github.com/skywind3000/ECDICT)（MIT）里的中考、高考词汇，发音用设备自带的语音朗读。

> **商用前必读：** cn-math-taxonomy 的内容是 CC BY-NC 4.0，不能直接商用。软件和单词词库可以商用。详见 [docs/LICENSE-REVIEW.md](docs/LICENSE-REVIEW.md)。

## 功能

**孩子**
- 摸底测评：自适应出题，十几到三十道题定位根因，生成学习路线
- 今日任务：到期复习、补漏洞、学新内容，自动排好
- 课程：按教材单元排列，每个知识点显示 0 到 3 级掌握度
- 练习：5 题一轮，选择、数值（带数字键盘）、简答、自评四种题型，答错给解析，连续答错建议先补先修
- 每日单词：小学核心词（600）、中考词汇（1601）、高考词汇（3668）；新词先看学习卡，再选释义或听音拼写；按 1、2、4、7、15、30 天间隔复习；错词本
- AI 助教：讲知识点、给提示（不直接给答案）、回答问题；只聊学习，拦截个人信息

**家长**
- PIN 保护的家长中心；最多 6 个孩子，孩子只用昵称
- 每天题量目标、学习时长上限、每天新词数量和词库
- 学习报告：7 天做题和正确率、各科进度、薄弱点、摸底记录、全部 AI 对话（安全提醒标黄）
- 一键开关 AI 助教；导出和删除全部数据

## 目录

```
server/    后端 API（Python / FastAPI）：图谱、诊断、掌握度、判题、AI 辅导、MCP 服务
web/       网页（React / Vite，PWA）
mobile/    Android / iOS App（Capacitor，界面来自 web/）
content/   内容包（cn-taxonomy 导入的图谱和题库、原创示例包）和单词词库（ECDICT）
tools/     cn-math-taxonomy 和 ECDICT 的导入脚本
deploy/    Dockerfile、docker-compose（含可选的 DeepTutor）、Caddy、环境变量模板
docs/      架构、内容包格式、部署、App 打包、商用许可审查
```

## 快速开始

```bash
cd server && pip install -e ".[dev]" && python -m lernself      # http://localhost:8090
cd web && npm install && npm run dev                              # http://localhost:5173
```

服务器部署见 [docs/DEPLOY.md](docs/DEPLOY.md)，App 打包见 [docs/APP.md](docs/APP.md)，架构说明见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 测试

```bash
cd server && pytest -q          # 判题、诊断、掌握度、背单词、API、权限、DeepTutor 协议、MCP
cd web && npm run build         # 类型检查 + 构建
```

## 许可

- LernSelf 自己的代码：版权归仓库所有者，许可方式待定。
- `content/packs/cn-taxonomy/`：CC BY-NC 4.0，来自 xiaoyang111222/cn-math-taxonomy，已转换格式。只能非商业使用。
- `content/packs/demo-math/`：LernSelf 原创，可随产品商用。
- `content/vocab/ecdict-school/`：MIT，来自 skywind3000/ECDICT，已选词和清洗。可随产品商用。
- 第三方组件见 [NOTICE](NOTICE)。
