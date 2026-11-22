# LernSelf 自学（微信小程序，中文版）

按人教版课本顺序的自学练习：摸底找漏洞、每日计划、练习讲解、背单词、“休息一下”提醒、家长设置。
免费，没有广告，不需要登录，所有学习记录只保存在手机的微信缓存里。

## 内容

| 内容 | 来源 | 许可 |
|---|---|---|
| 数学、语文、英语、物理知识点和题目（2222 个知识点，9035 道题） | cn-math-taxonomy | CC BY-NC 4.0（不能商用） |
| 英语单词（小学核心词、中考、高考，3717 词） | ECDICT | MIT |
| 小程序代码 | LernSelf | 自有 |

题目是 AI 生成的初稿，没有经过老师审核，小程序里已经写明，并提供“反馈问题”按钮。

## 为什么没有广告

《未成年人保护法》第七十四条：以未成年人为服务对象的在线教育网络产品和服务，不得插入网络游戏链接，不得推送广告等与教学无关的信息。
另外 cn-math-taxonomy 是 CC BY-NC 4.0，放广告就是商用，需要原作者另外授权。
所以小程序保留了“休息一下”（每做几道题弹出护眼休息卡片，倒计时后继续），但不放广告。我不是律师，商业化之前请找国内律师确认。

## 发布步骤

1. 在 https://mp.weixin.qq.com 注册小程序，主体选“个人”，拿到 AppID。
2. 填写小程序信息：名称（要全网唯一，例如“LernSelf 自学”）、简介、头像。服务类目选“教育服务 > 在线教育”，个人主体不需要资质。
3. 完成小程序备案（个人主体要身份证和人脸核验）。没有备案不能上线。
4. “用户隐私保护指引”：本小程序没有调用任何需要声明的隐私接口（不取头像昵称、手机号、位置、相册、剪贴板），按后台提示如实填写“未收集”即可。
5. 下载“微信开发者工具”，导入本文件夹 `editions/cn/miniprogram`，把 `project.config.json` 里的 `touristappid` 换成你的 AppID。
6. 编译后用“真机调试”在手机上走一遍：新建档案、摸底、练习、背单词、家长设置。
7. 点“上传”，填版本号（例如 1.0.0），再到后台“版本管理”提交审核，审核通过后发布。

可选：单词发音用微信官方的“微信同声传译”插件。在后台“设置 > 第三方设置 > 插件管理”添加插件（AppID `wx069ba97219f66d99`），
然后在 `app.json` 里加 `"plugins": {"WechatSI": {"version": "0.3.6", "provider": "wx069ba97219f66d99"}}`（版本号以插件页面为准），
再把 `lib/config.js` 里的 `tts` 改成 `true`。

## 结构

```
app.js / app.json / app.wxss     入口、页面列表、分包、底部标签栏、全局样式
lib/          引擎：content 内容加载，judge 判题，mastery 掌握度和每日计划，diagnosis 摸底，vocab 背单词，store 本地存储
components/   question 题目（数字键盘），rest 休息一下
pages/        今日、课程、单词、我的、知识点、练习、摸底、档案、关于
data/         课程目录（主包）
pkg_*/        各科题目和单词（分包，用到时异步加载，每个小于 2 MB）
test/         node test/engine.test.js、node test/static.test.js、node test/flow.test.js
```

引擎是从 LernSelf 服务器（Python）移植的，算法相同：贝叶斯知识追踪、间隔复习、按先修关系找根因的自适应摸底。

## 更新内容

内容来自 `editions/cn/packs/cn-taxonomy` 和 `editions/cn/vocab/ecdict-school`。改了内容后在仓库根目录运行：

```
python tools/build_miniprogram_data.py
cd editions/cn/miniprogram && node test/engine.test.js && node test/static.test.js && node test/flow.test.js
```
