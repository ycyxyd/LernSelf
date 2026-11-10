# 商用许可审查

审查日期：2026-11-07（第一次 2026-10-26）。依据：三个仓库在审查当天的 LICENSE、README、依赖清单和仓库里的数据文件，
以及 LernSelf 实际打包进去的依赖。这是技术层面的梳理，不是法律意见。正式商用前请律师复核，尤其是第 1、3、4、7 节。

## 结论

| 组成部分 | 许可 | 能否商用 | 条件 |
| --- | --- | --- | --- |
| cn-math-taxonomy 的知识图谱、题库、诊断代码 | CC BY-NC 4.0 | **不能**，除非作者单独授权 | 非商业使用要署名、注明修改、附许可链接 |
| DeepTutor | Apache-2.0 | 能 | 保留许可声明，注明修改，不用它的名称和标志做品牌；官方镜像里带 AGPL 组件（见 2.2） |
| TypeWords 的代码 | GPL-3.0 | 能，但有传染性 | 用了它的代码，整个 App 和网页前端都要按 GPL-3.0 开源；上架 iOS 有冲突 |
| TypeWords 仓库里的数据 | 第三方版权 | **不能** | 新概念英语课文和录音、词典释义都不是作者的 |
| ECDICT 词典数据（每日单词用） | MIT | 能 | 保留版权声明；数据来源有残余风险（见第 4 节） |
| LernSelf 自己的代码和界面 | 归你所有 | 能 | 依赖都是宽松许可（见第 5 节） |
| 示例内容包 demo-math | LernSelf 原创 | 能 | |

**整合后的软件（包括每日单词）可以商用。cn-math-taxonomy 的内容不能直接商用。TypeWords 的代码和数据都没有用进 LernSelf。**

商用模式（`LERNSELF_COMMERCIAL=true`）下，服务器拒绝加载 cn-taxonomy 内容包，只剩 demo-math 这个很小的原创包；
单词词库（ECDICT，MIT）在商用模式下照常加载。内容这一块要商用，有三条路：

1. 向 cn-math-taxonomy 作者申请商用授权。README 写的联系方式：X（Twitter）私信 @hassanyehiaa、邮箱 499749204@qq.com，或在仓库提 Issue。
   拿到书面授权后，用 `tools/import_cn_taxonomy.py --commercial-license <授权文件>` 重新导入，内容包会标成可商用。
2. 自己做内容包。格式见 [CONTENT-PACK.md](CONTENT-PACK.md)。课标条文本身是教育部的公文，可以作为依据，但知识点拆分、先修关系和题目要自己写。
3. 只做非商业运营：免费、无广告、无付费功能，也不用来给收费服务引流。

## 1. cn-math-taxonomy

- 2026-11-07 复核：最新提交 `b17bbe7` 的 LICENSE 和 10 月审查时一字不差，仍是 CC BY-NC 4.0 全文。README 开头新增了一段「商业授权」说明，写明付费课程、付费 App、机构收费服务都需要单独授权，并新增了邮箱联系方式。
- LICENSE 和 README 的许可证一节写明知识图谱数据、题库、诊断工具代码和文档都适用。`package.json` 里的 `"license": "ISC"` 是 npm 默认值，以 LICENSE 和 README 为准。
- `assets/vendor/` 里的 Cytoscape、dagre 是 MIT，LernSelf 没有用到。
- **什么算商业用途。** 许可第 1 条 i 款：主要目的是取得商业利益或金钱报酬。收费订阅、App 内购买、放广告、免费版用来推销收费课程、给学校或培训机构卖服务都算。
- **欧盟数据库权。** 许可第 4 条把数据库权也纳入了。欧盟的数据库特殊权利只保护欧盟国民、欧盟居民或欧盟企业做的数据库（指令 96/9/EC 第 11 条）。作者看起来在中国（提交时区 +0800、QQ 邮箱），这项权利多半不适用；汇编作品的著作权和许可本身仍然适用，不能据此照搬。
- **署名要求（非商用时也要做）。** LernSelf 的「关于与许可」页面列出来源、作者仓库链接、许可链接、免责说明，并注明「已转换为 LernSelf 内容包格式」。
- **诊断引擎。** 原版诊断代码（`diagnose/engine.js`）也是 CC BY-NC。LernSelf 的诊断（`server/lernself/diagnosis.py`）是另写的 Python 实现，结构不同：原版是按栈回溯、离散状态；LernSelf 用每个知识点的信念值和信息熵选题。两者共用一些设计思路（答错出更容易的确认题、答对推断先修已掌握）。著作权保护代码表达，不保护算法思路；如果要商用又拿不到授权，建议让律师看一下这部分。
- **上游来源。** 知识点按人教版教材目录组织。章节标题这类简短的事实性信息一般不受著作权保护；「人教版」是人民教育出版社的商标，只能描述性地使用，不要暗示官方合作。
- **内容质量。** 作者声明全部是 AI 生成的初稿，未经教师审核。LernSelf 在测评结果页和「关于」页面都显示了这个提示。

## 2. DeepTutor

### 2.1 Apache-2.0

- 2026-11-07 复核：最新提交 `60fb3bd` 的 LICENSE 没有变化。
- 可以商用、修改、闭源分发。条件：分发时附上许可全文；修改过的文件要注明；仓库里的第三方声明（`THIRD_PARTY_NOTICES.md`）要一起保留。
- 许可不授予商标权（第 6 条）。产品名、图标、宣传里不要用「DeepTutor」做品牌；「AI 辅导基于开源项目 DeepTutor」这种描述性用法没问题。
- LernSelf 没有复制 DeepTutor 的代码，只通过它公开的 WebSocket 接口（`/ws`，协议 2.0）调用，并通过 MCP 把课程图谱提供给它。两边是独立程序。

### 2.2 DeepTutor 镜像里的 AGPL 组件

DeepTutor 现在把依赖拆成了模块。**PyMuPDF** 和 **pymupdf4llm**（AGPL-3.0 或 Artifex 商业许可）在 `requirements/modules/parsing.txt`
和 `parser-pymupdf4llm.txt` 里。默认的 `requirements.txt` 经 `requirements/full.txt` 包含了 parsing 模块，官方 Dockerfile 装的就是它，所以官方镜像里仍然有这两个库。

- LernSelf 本身不受影响：它是单独的进程，只通过网络协议和 DeepTutor 通信。
- 原样运行官方镜像：不修改就没有公开源码的额外义务。
- 如果修改了 DeepTutor 并让用户（通过 LernSelf 间接地）使用它，AGPL 第 13 条可能要求向这些用户提供修改后的源代码。做法：公开修改，或向 Artifex 购买商业许可，或自己构建只装 `requirements/server.txt` 的精简镜像（不含 PDF 解析和知识库；儿童辅导主要用对话功能，上线前要实测这样能否正常工作）。

## 3. TypeWords（zyronon/TypeWords）

审查的是 2026-10-17 的提交 `1bcc2a2`。

### 3.1 代码：GPL-3.0

- GPL-3.0 允许商用和收费，但是强 copyleft：把它的代码（或改写后的代码）放进 LernSelf 分发，整个合并作品都要按 GPL-3.0 提供源代码。网页前端的 JavaScript 发给用户浏览器、App 安装包发到应用商店，都属于分发。
- 自由软件基金会（FSF）的立场是 App Store 的使用条款和 GPL 冲突（2010 年 GNU Go 因此从 App Store 下架），GPL 代码上架 iOS 有被要求下架的风险。
- 所以 LernSelf **没有使用 TypeWords 的任何代码**。每日单词板块是另写的。学习卡、听音拼写、看词选义、按记忆曲线复习、错词本这些是通用的功能思路，不受著作权保护。

### 3.2 仓库里的数据：不能用

| 文件 | 内容 | 问题 |
| --- | --- | --- |
| `public/dicts/en/article/NCE_1.json`、`public/sound/article/nce1/`（约 5.5 MB 录音） | 新概念英语第一册的课文、中文译文和录音 | 版权属于出版社（培生教育和外研社），GPL 不能覆盖别人的作品。商用和非商用都不应该再分发 |
| `public/dicts/en/word/CET4_T.json`（2607 词） | 四级词汇，带释义、近义词、词源长文 | 释义和词源文字来自多部第三方词典和词源网站，作者没有权利按 GPL 授权。而且四级是大学水平 |
| 其它词库（CET-6、GRE、雅思等） | README 写明「仅官方网站」 | 不在仓库里，也没有任何许可 |

### 3.3 它依赖的外部服务

- 发音用有道的 `dict.youdao.com/dictvoice` 和百度翻译的 `gettts`，都是非公开接口，商用要和有道智云或百度签约。
- `public/libs/` 里打包了 51.la 统计 SDK（标注 All Rights Reserved，不是开源软件），代码里还调用 umami 统计。儿童类应用的商店政策不允许这类第三方统计。

LernSelf 的发音改用设备自带的语音朗读（见第 4 节），不调用任何在线接口，也没有统计 SDK。

## 4. ECDICT（每日单词的词库）

- 仓库 skywind3000/ECDICT，审查提交 `39cfb96`（2026-11-02）。LICENSE 是 MIT（Copyright (c) 2025 Linwei）：可以商用、修改、闭源，条件是保留版权和许可声明。LernSelf 在「关于与许可」页面和 `NOTICE` 里都保留了。
- **残余风险。** ECDICT 的 README 说明数据是作者多年从各种来源整理的：网上找到的 EDictAZ.txt、一份四六级到 GRE 的词表、从各种资料爬取的音标、开源字典 cdict，以及网友贡献。这些来源本身的授权没有逐一说明，MIT 只能覆盖作者有权授权的部分。
- **LernSelf 怎么降低风险。** 只取中考、高考标签下的约 3700 个基础词；按词频选词、排序（选择和编排是 LernSelf 自己做的）；去掉专业领域义项，每词最多两个词性、每个词性三个义项；音标统一改写成新式符号。像「apple n. 苹果」这样的基础词简短释义，单条几乎不可能受著作权保护。
- **想彻底消除风险**：请编辑或老师重写释义（或用 AI 生成后人工审核），做成自有词库包，替换 `content/vocab/ecdict-school/`。词库包格式见 [CONTENT-PACK.md](CONTENT-PACK.md)。
- **发音。** 网页用浏览器的 Web Speech API，App 用系统语音（Android TTS、iOS AVSpeechSynthesizer，经 Capacitor 插件调用）。这些是操作系统自带功能，App 里使用不需要额外授权。注意：桌面版 Chrome 的部分英语语音是谷歌在线语音，会把要读的单词发给谷歌；LernSelf 优先选本地语音，发出去的也只是英语单词本身，不含个人信息。

## 5. LernSelf 打包进去的依赖

都是宽松许可，可以商用，分发时附上许可声明即可（见仓库根目录 `NOTICE`）。

- 后端（Python）：FastAPI、Pydantic、PyJWT、mcp 等是 MIT；Starlette、Uvicorn、HTTPX、websockets、click、idna 是 BSD-3-Clause；python-multipart、opentelemetry-api 是 Apache-2.0；cryptography 是 Apache-2.0 或 BSD；certifi 是 MPL-2.0（不修改就没有额外义务）。
- 网页（JavaScript）：React、React Router、Capacitor 是 MIT；DOMPurify 按 Apache-2.0 使用；Lucide 图标（lucide-react）是 ISC。
- 字体：Inter（SIL Open Font License 1.1），通过 @fontsource 打包进网页，**从自己的服务器加载**。没有用 Google Fonts，避开了德国法院认定的谷歌字体传输 IP 问题（LG München I，2022 年 1 月判决）。中文用系统自带字体。
- App 外壳：Capacitor 及插件（包括 @capacitor-community/text-to-speech）都是 MIT。
- 界面：这次用 Claude Design 重新设计（画布「LernSelf 正式版界面」），品牌标识、配色和版式是新做的，不是从别处复制的。原来的卡通吉祥物已经去掉。

## 6. AI 模型服务

孩子的提问会发给你配置的模型服务（直接配置，或经过 DeepTutor）。模型服务商的条款和这几个仓库的许可无关，但对儿童产品是硬约束：

- 先确认服务商允许面向未成年人的产品。Anthropic 允许，但要求额外的安全措施、告知用户在和 AI 对话、遵守儿童隐私法规（[Anthropic 面向未成年人产品的指南](https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors)）。其它服务商以各自最新条款为准，很多消费类条款要求 13 岁以上。
- DSGVO：和服务商签数据处理协议（AVV，第 28 条）；服务器在欧盟以外时要有传输依据。优先选欧盟托管的模型或自建模型。
- 自建开源模型（`TUTOR_BACKEND=openai` 接 vLLM、Ollama 等）可以避开第三方条款，但要看模型本身的许可是否允许商用。

LernSelf 已做的：默认离线模式；家长可以随时关掉 AI；孩子说出电话、住址、邮箱等个人信息时消息直接拦下，不发给模型；不发送昵称和账号；回复里的链接会被隐藏；全部对话家长可见，90 天后自动删除；每天有次数上限。

## 7. 面向儿童的其它法规（德国和欧盟）

- **DSGVO 第 8 条**：德国 16 岁以下要家长同意。LernSelf 由家长注册并勾选同意，孩子只用昵称；家长可以导出和删除全部数据（包括背单词记录）。
- **隐私说明和 Impressum**：模板已在应用里，运营方信息通过环境变量填入。德语正式版要请律师审核。
- **欧盟 AI 法案**：第 50 条（告知用户在和 AI 对话）从 2026-08-02 起适用，对话界面写明「AI 助教是 AI」。附件三里教育类的高风险义务由《数字综合法案》（条例 (EU) 2026/1744）推迟到 2027-12-02（[National Law Review](https://natlawreview.com/article/eu-digital-omnibus-ai-enters-force)），针对教育和培训机构里使用的系统；家庭自学一般不在范围内，卖给学校前要评估。
- **应用商店**：Apple「儿童」类目和 Google Play「家庭」政策要求不放第三方广告和统计 SDK、外部链接放在家长门后面。LernSelf 没有统计或广告 SDK；App 里的外部链接只有输入家长 PIN 后才能打开。
- **美国用户**：面向美国 13 岁以下儿童，还要遵守 COPPA。

## 8. 上线前清单

- [ ] 决定内容来源：申请 cn-math-taxonomy 商用授权，或自己做内容包，或保持非商业运营
- [ ] 商用时设置 `LERNSELF_COMMERCIAL=true`，确认「关于与许可」页面只显示可商用的内容包
- [ ] 决定词库：直接用 ECDICT（MIT，接受第 4 节的残余风险），或请人重写释义做自有词库
- [ ] 不要把 TypeWords 的代码或数据（尤其是新概念英语）加进来
- [ ] 填写运营方信息（`OPERATOR_NAME`、`OPERATOR_ADDRESS`、`OPERATOR_EMAIL`），请律师审核德语隐私说明
- [ ] 选定 AI 模型服务商，确认其条款允许儿童产品，签数据处理协议
- [ ] 如果修改 DeepTutor，按 2.2 处理 AGPL 义务
- [ ] 请老师抽查要上线的年级和科目的题目、先修关系和单词释义

## 9. 三语版的内容来源（2026-11-10）

三语版（默认版本）不包含 cn-math-taxonomy，也不包含 TypeWords 的任何东西。

| 内容 | 来源 | 能否商用 |
| --- | --- | --- |
| 数学包 `lernself-mathe`（1 至 6 年级，德英中三语） | LernSelf 原创 | 能 |
| 英语词汇 `lernself-englisch`（1411 词，德语释义） | 选词和德语释义是 LernSelf 自己写的；音标和词形来自 ECDICT（MIT） | 能，保留 ECDICT 的版权声明 |
| AI 学习路径 | 运行时由你配置的模型生成 | 取决于模型服务商的条款，主流服务商把输出的权利给用户 |
| DeepTutor | Apache-2.0，独立服务，通过接口调用 | 能，条件见第 2 节 |

注意：
- 数学包和德语释义是 AI 写的，作者核对过，没有经过教师审核。界面上有相应提示。上线前建议请老师抽查。
- AI 生成的学习路径没有人工审核。界面上每条路径都标明「由 AI 生成」，家长可以查看和删除。
- ECDICT 的中文释义没有用进三语版：它对一些基础词把罕见义项排在前面（mum 排第一的是「菊花」）。
- 中国课程的内容放在 `editions/cn/`，只在中文版里加载，许可情况见第 1 节和第 4 节。

## 10. 常见问题（2026-11-07）

**用 Rust（或别的语言）重写 cn-math-taxonomy，是不是就不用授权了？**
不是。许可管的主要是数据（知识点、先修关系、题目），换语言不改变数据。把它的代码逐行翻译成另一种语言属于改编，仍受 CC BY-NC 约束。诊断的算法思路不受保护，LernSelf 已经另写了实现。

**题库和知识图谱能完整复刻吗？**
不能。原样复制是复制，逐题改写、逐条照着先修边表重排是改编，都要授权。单个事实（某个知识点依赖另一个）不受保护，但两千多个知识点、三千多条先修边的整体选择和编排是作者的汇编成果。作者声明题目是 AI 初稿，按中国法院 2025 年的倾向，没有实质人工投入的 AI 内容可能不构成作品；但哪些题有人工修改外人无法证明，而且目录核对、取舍、编排明显有人工投入，不要依赖这一点。
合法的做法是独立重建：以教育部课程标准和教材章节名（事实）为依据自己拆知识点；先修关系由老师或自己分析，不对照它的边表；题目自己出或用 AI 生成后请老师审核；保留过程记录（提示词、审核记录、提交历史），证明是独立完成的。

**TypeWords 单独做成云端项目可以吗？**
可以，GPL-3.0 允许收费。它是 Nuxt 网页，前端 JavaScript 发到用户浏览器就是分发，要按 GPL-3.0 提供完整源代码（包括你的修改）并写明许可。纯服务端、只通过接口通信的自有后端可以闭源。上线前要去掉新概念英语课文和录音、CET-4 词库、51.la 统计、有道和百度的非公开接口（见第 3 节）；名称和标志另起，不要用 TypeWords 做品牌。和 LernSelf 只用链接或接口互通，不要把它的代码放进 LernSelf，否则 LernSelf 的前端也要按 GPL 开源。要打包进 iOS App，先看 3.1 的 App Store 冲突。

**重写一遍 TypeWords，就是我自己的了吗？**
看怎么重写。照着功能清单独立写（不看它的源码、不复制它的样式、图标、界面文案和词库），新代码的著作权归你。对着它的源码逐个文件改写或翻译，结果仍是 GPL 的改编作品。功能和思路本身谁都不拥有，别人也可以做同样的功能。LernSelf 的每日单词就是按这种方式独立写的。
