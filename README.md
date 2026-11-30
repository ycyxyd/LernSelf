# LernSelf

给在德国上学的孩子用的自学 App，界面有德语、英语、中文三种语言。先做一次摸底，找出真正卡住的知识点，然后按先修顺序补上；做错了 AI 助教先给提示，学会的内容按间隔自动复习；每天背一组英语单词。家长设置学习时长、查看报告和全部 AI 对话。

- **AI 部分基于 [DeepTutor](https://github.com/HKUDS/DeepTutor)**（Apache-2.0）：AI 助教的讲解，以及按年级和学习目标生成学习路径。DeepTutor 作为独立服务运行，LernSelf 通过它的接口调用。也可以直接接任何 OpenAI 兼容的模型接口。
- **自带内容都是原创**：1 至 6 年级数学（三语，26 个知识点，321 道题），德国学校英语词汇（1411 词，德语释义）。
- **其他科目和年级由 AI 生成学习路径**：输入主题（比如下次考试的内容），AI 按年级、联邦州和学校类型安排知识点和练习。
- 中国课程的内容（cn-math-taxonomy，CC BY-NC）不在这个版本里，放在 `editions/cn/`。中文版做成了免费、无广告的微信小程序：`editions/cn/miniprogram`（见那里的 README）。

> 三语版里的软件和自带内容都可以商用，条件见 [docs/LICENSE-REVIEW.md](docs/LICENSE-REVIEW.md)。自带内容和 AI 生成的内容没有经过教师审核，上线前建议请老师抽查。

## 功能

**孩子**
- 摸底测评：自适应出题，十几到三十道题定位根因，生成学习路线
- 今日任务：到期复习、补漏洞、学新内容，自动排好
- AI 学习路径：选科目，输入主题，一两分钟生成知识点和练习；每条路径有自己的摸底测评
- 课程：自带的数学课程按年级和单元排列，每个知识点显示 0 到 3 级掌握度
- 练习：5 题一轮，选择、数值（带数字键盘）、简答、自评四种题型，答错给解析，连续答错建议先补先修
- 每日单词：德国学校英语词汇四本（小学 267、5 至 6 年级 722、7 至 8 年级 422、9 至 10 年级 267）；新词先看学习卡，再选释义或听音拼写；按 1、2、4、7、15、30 天间隔复习；错词本
- AI 助教：讲知识点、给提示（不直接给答案）、回答问题；只聊学习，拦截个人信息

**家长**
- PIN 保护的家长中心；最多 6 个孩子，孩子只用昵称；每个孩子单独设语言，可选填联邦州和学校类型
- 查看和删除 AI 学习路径；可以关闭「孩子自己生成学习路径」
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

服务器部署见 [docs/DEPLOY.md](docs/DEPLOY.md)，会员和优惠码见 [docs/MEMBERSHIP.md](docs/MEMBERSHIP.md)，App 打包见 [docs/APP.md](docs/APP.md)，上架步骤见 [docs/RELEASE.md](docs/RELEASE.md)，架构说明见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 测试

```bash
cd server && pytest -q          # 判题、诊断、掌握度、背单词、API、权限、DeepTutor 协议、MCP
cd web && npm run build         # 类型检查 + 构建
```

## 许可

- LernSelf 自己的代码：版权归仓库所有者，许可方式待定。
- `content/packs/lernself-mathe/`：LernSelf 原创，可随产品商用。
- `content/vocab/lernself-englisch/`：选词和德语释义是 LernSelf 原创；音标和词形来自 skywind3000/ECDICT（MIT）。可随产品商用。
- `editions/cn/`：中文版的内容。其中 `cn-taxonomy` 是 CC BY-NC 4.0，只能非商业使用；`ecdict-school` 是 MIT。
- 第三方组件见 [NOTICE](NOTICE)。
