# 内容包格式

一个内容包是 `content/packs/` 下的一个目录，包含四个 UTF-8 JSON 文件。服务器启动时加载所有内容包，合并成一张知识图谱。

```
content/packs/my-pack/
  pack.json       元数据和许可
  topics.json     知识点
  edges.json      先修关系
  questions.json  题目
```

## 多语言字段

`name`、`unit`、`domain`、`summary`、`goals`（列表里的每一项）、`prompt`、`explanation`、选项的 `text`、`answer`、`accept`，以及 pack.json 里的 `name`、`license.attribution`，都可以写成一个字符串，或者写成 `{"de": "…", "en": "…", "zh": "…"}`。服务器按请求语言取值，缺少的语言依次退到 de、en、zh。数值题的 `answer` 用小数点、多个数用逗号隔开（数据格式），显示和判题时按语言处理。例子见 `content/packs/lernself-mathe`，它由 `tools/build_starter_math.py` 生成。

## pack.json

```json
{
  "id": "my-pack",
  "name": "我的小学数学",
  "version": "1.0.0",
  "subjects": [{ "id": "math", "name": "数学" }],
  "license": {
    "spdx": "LicenseRef-Own",
    "url": null,
    "commercial": true,
    "attribution": "某某原创，可随产品商用。",
    "source": null
  },
  "review_status": "teacher-reviewed",
  "fallback": false
}
```

- `license.commercial`：商用模式（`LERNSELF_COMMERCIAL=true`）只加载 `true` 的包。拿不准就写 `false`。
- `review_status`：`ai-draft`（AI 初稿）、`author-checked`、`teacher-reviewed`。是 `ai-draft` 时界面会提示内容未经教师审核。
- `fallback: true`：示例包。它覆盖的学科已经有正式内容包时，不加载它。
- 学科 id 目前有 `math`、`chinese`、`english`、`physics`，其它 id 也能用，排在后面。

## topics.json

```json
[{
  "id": "my_m001",
  "subject": "math",
  "name": "10以内加法",
  "grade": 1,
  "term": "上",
  "unit": "一年级上册 第3单元 加一加",
  "domain": "数与代数",
  "kind": "procedural",
  "summary": "把两部分合起来求一共有多少，用加法。",
  "goals": ["能口算 10 以内的加法", "能看图列出加法算式"],
  "order": 0
}]
```

- `id` 在所有内容包里必须唯一，建议加包前缀。
- `grade`：1 到 9 是一至九年级，10 起是高中各册（标签见 `server/lernself/content.py` 的 `GRADE_LABELS`）。
- `term`：`上` 或 `下`；`unit` 相同的知识点在地图上归为一个单元；`order` 决定单元内和单元间的顺序。
- `summary` 和 `goals` 会给孩子看，也会作为 AI 辅导的上下文，写成孩子能读懂的话。

## edges.json

```json
[{ "from": "my_m001", "to": "my_m005", "strength": "hard" }]
```

`from` 是先修，`to` 是后续。`hard` 表示不会先修就学不会后续，诊断和学习计划会严格按它排；`soft` 表示有帮助但不是必需。可以跨内容包连边。图里不能有环，否则服务器启动时报错。

## questions.json

```json
[
  { "id": "my_m001_q1", "topic": "my_m001", "level": 1, "type": "numeric",
    "prompt": "3 + 4 = ?", "answer": "7", "explanation": "3 再数 4 个是 7。" },
  { "id": "my_m001_q2", "topic": "my_m001", "level": 2, "type": "choice",
    "prompt": "哪个算式的结果是 9？", "answer": "B",
    "choices": [{ "key": "A", "text": "4 + 4" }, { "key": "B", "text": "5 + 4" }, { "key": "C", "text": "6 + 4" }],
    "explanation": "5 + 4 = 9。" }
]
```

| 字段 | 说明 |
| --- | --- |
| `level` | 1 基础，2 标准，3 提高 |
| `type` | `choice` 选择题（`answer` 是选项字母）；`numeric` 数值题；`short` 简答题（和 `answer`、`accept` 比较，忽略空格和全半角）；`self` 开放题（孩子看参考答案自己判断） |
| `accept` | `short` 题的其它正确写法 |
| `unordered` | `numeric` 题有多个空时，顺序不限 |
| `percent` | 答案是百分数的数值部分，填 50 或 50% 都算对 |
| `figure` | 可选的 SVG 字符串，用 `currentColor` 着色以适配深色模式；显示前会过滤脚本和外部链接 |

数值题能识别整数、小数、分数（`3/8`）、百分数、负数、多个空（逗号隔开），允许孩子在数后面带单位（`20 m/s`、`30°`）。

每个知识点至少 3 到 4 道题才能正常诊断和练习：诊断时第一题用标准难度，确认题用最简单的那一级。

## 校验

```bash
cd server && pytest -q    # 其中一项测试会检查每道题的参考答案都能被判题器判对
```

# 单词词库包

背单词用的词库放在 `content/vocab/` 下，一个目录一个包，服务器启动时全部加载（商用模式下只加载 `license.commercial=true` 的包）。

```
content/vocab/ecdict-school/
  pack.json    元数据、许可、词书列表
  words.json   词条
  LICENSE      上游许可原文（MIT）
```

## pack.json

```json
{
  "id": "ecdict-school",
  "name": "中小学英语词汇",
  "version": "ecdict-39cfb967",
  "license": { "spdx": "MIT", "url": "…", "commercial": true, "attribution": "…", "source": "…", "commit": "…" },
  "review_status": "machine-cleaned",
  "books": [
    { "id": "primary", "name": "小学核心词", "level": "小学", "description": "…", "count": 600 },
    { "id": "zk", "name": "中考词汇", "level": "初中", "description": "…", "count": 1601 },
    { "id": "gk", "name": "高考词汇", "level": "高中", "description": "…", "count": 3668 }
  ]
}
```

词书 id 在所有词库包里要唯一。孩子默认用的词书：六年级及以下 `primary`，七到九年级 `zk`，高中 `gk`；家长可以在家长中心改。

## words.json

```json
[{ "id": "environment", "w": "environment", "ph": "ɪnˈvaɪrənmənt",
   "s": [["n.", "环境；外界；围绕"]], "f": { "复数": "environments" }, "b": ["gk", "zk"], "r": 855 }]
```

| 字段 | 说明 |
| --- | --- |
| `id` | 小写单词，所有词库包里唯一 |
| `w` | 显示的拼写（拼写练习按它判断，不分大小写） |
| `ph` | 音标，不带斜杠 |
| `s` | 释义：`[词性, 义项]` 的列表，义项之间用全角分号。第一个词性的前两个义项会作为选择题的选项 |
| `f` | 词形，可选：复数、过去式、过去分词、现在分词、第三人称单数、比较级、最高级 |
| `b` | 属于哪些词书 |
| `r` | 排序用的词频名次，越小越先学 |

用 `tools/import_ecdict.py` 可以从 ECDICT 重新生成；自己的词库照这个格式写一个新目录即可，比如请老师审核过释义的版本。

## 多语言词库

`s` 可以是 `{"de": [[词性, 释义]], "zh": […]}`，按孩子的语言取，没有就退到德语。`f` 的键用代码：`pl`、`past`、`pp`、`ing`、`3sg`、`comp`、`sup`。词书可以带 `grades`（适用年级，用来选默认词书）、`new_task`（新词的检验方式：`choice` 或 `spell`）、`spell_from`（复习到第几级改用拼写）。包级别的 `voice` 是朗读语言，默认 `en-GB`。例子见 `content/vocab/lernself-englisch`，由 `tools/build_vocab_de.py` 从 `tools/vocab_de/*.tsv` 生成。
