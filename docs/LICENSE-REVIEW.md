# 商用许可审查

审查日期：2026-10-26。依据：两个仓库当时的 LICENSE、README、依赖清单，以及 LernSelf 实际打包进去的依赖。
这是技术层面的梳理，不是法律意见。正式商用前请律师复核，尤其是第 1 节和第 5 节。

## 结论

| 组成部分 | 许可 | 能否商用 | 条件 |
| --- | --- | --- | --- |
| cn-math-taxonomy 的知识图谱、题库、课标映射、诊断代码 | CC BY-NC 4.0 | **不能**，除非作者单独授权 | 非商业使用要署名、注明修改、附许可链接 |
| DeepTutor | Apache-2.0 | 能 | 保留许可声明，注明修改，不用它的名称和标志做品牌；官方镜像里带 AGPL 组件（见 2.2） |
| LernSelf 自己的代码（server、web、mobile） | 归你所有 | 能 | 依赖都是宽松许可（见第 3 节） |
| 示例内容包 demo-math（14 个知识点、56 道题） | LernSelf 原创 | 能 | |

**整合后的软件可以商用，cn-math-taxonomy 的内容不能直接商用。**

商用模式（`LERNSELF_COMMERCIAL=true`）下，服务器拒绝加载 cn-taxonomy 内容包，只剩 demo-math 这一个很小的原创包。
要商用，内容这一块有三条路：

1. 向 cn-math-taxonomy 作者申请商用授权。README 写的联系方式：X（Twitter）私信 @hassanyehiaa，或在仓库提 Issue。
   拿到书面授权后，用 `tools/import_cn_taxonomy.py --commercial-license <授权文件>` 重新导入，内容包会标成可商用。
2. 自己做内容包。格式见 [CONTENT-PACK.md](CONTENT-PACK.md)。课标条文本身是教育部的公文，可以作为依据，但知识点拆分、先修关系和题目要自己写。
3. 只做非商业运营：免费、无广告、无付费功能，也不用来给收费服务引流。

## 1. cn-math-taxonomy

- LICENSE 文件是 CC BY-NC 4.0 全文；README「许可证」一节写明知识图谱数据、题库、诊断工具代码和文档都适用，商用要联系作者单独授权。
- `package.json` 里写的是 `"license": "ISC"`。这是 npm 的默认值，和 LICENSE、README 矛盾。以 LICENSE 和 README 为准，不要依赖 ISC 这一行。
- `assets/vendor/` 里的 Cytoscape、dagre 是 MIT，LernSelf 没有用到它们。
- **什么算商业用途。** 许可第 1 条 i 款：主要目的是取得商业利益或金钱报酬。按这个定义，下面都算：收费订阅、App 内购买、放广告、公司官网上的免费版用来推销收费课程、给学校或培训机构卖服务。
- **欧盟数据库权。** 许可第 4 条把数据库权也纳入了。在欧盟，商业性地提取图谱或题库的大部分内容，同样需要授权。
- **署名要求（非商用时也要做）。** LernSelf 已经做到：「关于与许可」页面列出来源、作者仓库链接、许可链接、免责说明，并注明「已转换为 LernSelf 内容包格式」。
- **诊断引擎。** cn-math-taxonomy 的诊断代码（`diagnose/engine.js`）也是 CC BY-NC。LernSelf 的诊断（`server/lernself/diagnosis.py`）是另写的 Python 实现，结构不同：原版是按栈回溯、离散状态；LernSelf 用每个知识点的信念值和信息熵选题。两者共用一些设计思路，比如「答错出一道更容易的确认题」「答对就推断先修已掌握」。著作权保护的是代码表达，不保护算法思路，但如果要商用又拿不到作者授权，建议让律师看一下这部分。
- **上游来源。** 知识点按人教版教材目录组织，部分目录取自第三方电子课本网站。章节标题这类简短的事实性信息一般不受著作权保护；「人教版」是人民教育出版社的商标，只能描述性地使用（比如「按人教版顺序」），不要暗示官方合作。
- **内容质量。** 作者声明全部是 AI 生成的初稿，未经教师审核。给孩子用之前，商用版本最好请老师抽查。LernSelf 在诊断结果页和「关于」页面都显示了这个提示。

## 2. DeepTutor

### 2.1 Apache-2.0

- 可以商用、修改、闭源分发。条件：分发时附上许可全文；修改过的文件要注明；仓库里的第三方声明（`THIRD_PARTY_NOTICES.md`：CSSwitch、Hermes Agent、thinking-orbs，都是 MIT）要一起保留。
- 许可不授予商标权（第 6 条）。产品名、图标、宣传里不要用「DeepTutor」做品牌；说「AI 辅导基于开源项目 DeepTutor」这种描述性用法没问题。LernSelf 的「关于」页就是这样写的。
- LernSelf 没有复制 DeepTutor 的代码，只通过它公开的 WebSocket 接口（`/ws`，协议 2.0）调用，并通过 MCP 把课程图谱提供给它。两边是独立程序，LernSelf 的许可不受 DeepTutor 影响。

### 2.2 DeepTutor 镜像里的 AGPL 组件

DeepTutor 的运行依赖（`requirements.txt`）包含 **PyMuPDF** 和 **pymupdf4llm**，这两个是 AGPL-3.0 或 Artifex 商业许可的双许可。
官方 Docker 镜像（`ghcr.io/hkuds/deeptutor`）里也有它们。影响：

- LernSelf 本身不受影响：它是单独的进程，只通过网络协议和 DeepTutor 通信，没有链接这些库。
- 原样运行官方镜像：不修改就没有公开源码的额外义务。
- 如果你修改了 DeepTutor 并让用户（通过 LernSelf 间接地）使用它，AGPL 第 13 条可能要求你向这些用户提供修改后的源代码。最简单的做法是把修改公开（DeepTutor 本来就开源），或者向 Artifex 购买商业许可，或者构建一个不含 PyMuPDF 的 DeepTutor 镜像（会失去 PDF 解析功能，儿童辅导用不到）。

## 3. LernSelf 打包进去的依赖

都是宽松许可，可以商用，分发时附上许可声明即可（见仓库根目录 `NOTICE`）。

- 后端（Python）：FastAPI、Pydantic、PyJWT、mcp 等是 MIT；Starlette、Uvicorn、HTTPX、websockets、click、idna 是 BSD-3-Clause；python-multipart、opentelemetry-api 是 Apache-2.0；cryptography 是 Apache-2.0 或 BSD；certifi 是 MPL-2.0（不修改它就没有额外义务）。
- 网页（JavaScript）：React、React Router、Capacitor 是 MIT；DOMPurify 是 MPL-2.0 或 Apache-2.0 双许可，按 Apache-2.0 使用。
- App 外壳：Capacitor 及插件都是 MIT。
- 吉祥物「小灯」、图标和界面设计是这次新画的，不是从别处复制的。

## 4. AI 模型服务

孩子的提问会发给你配置的模型服务（直接配置，或经过 DeepTutor）。模型服务商的条款和这两个仓库的许可无关，但对儿童产品是硬约束：

- 先确认服务商允许面向未成年人的产品。Anthropic 允许，但要求：额外的安全措施、告知用户在和 AI 对话、遵守儿童隐私法规并在网站上说明（[Anthropic 面向未成年人产品的指南](https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors)）。其它服务商以各自最新条款为准，很多消费类条款要求 13 岁以上。
- DSGVO：和服务商签数据处理协议（AVV，第 28 条）；服务器在欧盟以外时要有传输依据（标准合同条款或充分性认定）。优先选欧盟托管的模型或自建模型。
- 自建开源模型（通过 `TUTOR_BACKEND=openai` 接 vLLM、Ollama 等）可以避开第三方条款，但要看模型本身的许可是否允许商用。

LernSelf 已做的：默认离线模式（不接模型，不发任何数据）；家长可以随时关掉 AI；孩子说出电话、住址、邮箱等个人信息时消息直接拦下，不发给模型；不发送昵称和账号；回复里的链接会被隐藏；全部对话家长可见，90 天后自动删除；每天有次数上限。

## 5. 面向儿童的其它法规（德国和欧盟）

- **DSGVO 第 8 条**：德国 16 岁以下要家长同意。LernSelf 由家长注册并勾选同意，孩子只用昵称；家长可以导出和删除全部数据。
- **隐私说明和 Impressum**：模板已在应用里，运营方信息通过环境变量填入。德语正式版要请律师审核。
- **欧盟 AI 法案**：第 50 条（告知用户在和 AI 对话）从 2026-08-02 起适用，LernSelf 已经在对话界面写明「小灯是 AI」。附件三里教育类的高风险义务（评估学习结果、引导学习过程）原定 2026-08-02，《数字综合法案》（条例 (EU) 2026/1744，2026-07-27 生效）推迟到 2027-12-02（[National Law Review](https://natlawreview.com/article/eu-digital-omnibus-ai-enters-force)）。这一条针对教育和培训机构里使用的系统；家庭自学一般不在范围内，但如果卖给学校，要提前评估。
- **应用商店**：Apple「儿童」类目和 Google Play「家庭」政策都要求不放第三方广告和统计 SDK、外部链接放在家长门后面。LernSelf 没有任何统计或广告 SDK；App 里的外部链接只有输入家长 PIN 后才能打开；AI 回复里的链接会被隐藏。
- **美国用户**：如果面向美国 13 岁以下儿童，还要遵守 COPPA。

## 6. 上线前清单

- [ ] 决定内容来源：申请 cn-math-taxonomy 商用授权，或自己做内容包，或保持非商业运营
- [ ] 商用时设置 `LERNSELF_COMMERCIAL=true`，确认「关于与许可」页面只显示可商用的内容包
- [ ] 填写运营方信息（`OPERATOR_NAME`、`OPERATOR_ADDRESS`、`OPERATOR_EMAIL`），请律师审核德语隐私说明
- [ ] 选定 AI 模型服务商，确认其条款允许儿童产品，签数据处理协议
- [ ] 如果修改 DeepTutor，按 2.2 处理 AGPL 义务
- [ ] 请老师抽查要上线的年级和科目的题目和先修关系
