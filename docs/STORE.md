# 商店资料和问卷答案

文字在 `store/listing.json`（德语、英语、简体中文），长度用 `python tools/check_store_texts.py` 检查。图片在 `store/images/`。URL 里的 `DEINE-DOMAIN` 换成正式域名。

## 图片

| 文件夹 | 用途 | 尺寸 |
|---|---|---|
| `ios-iphone-6.9/{de,en,zh}` | App Store iPhone 6.9 英寸 | 1290 × 2796 |
| `ios-ipad-13/{de,en,zh}` | App Store iPad 13 英寸（App 支持 iPad，所以必须有） | 2064 × 2752 |
| `play-phone/{de,en,zh}` | Google Play 手机截图 | 1080 × 1920 |
| `play-tablet-10/{de,en,zh}` | Google Play 10 英寸平板截图 | 1600 × 2560 |
| `play-feature/{de,en,zh}.jpg` | Google Play 宣传图 | 1024 × 500 |
| `play-icon-512.png` | Google Play 图标 | 512 × 512 |

每种语言 6 张：今日计划、学习路径、错题讲解、AI 助教、单词、家长中心。截图里的孩子和家庭是演示数据，学习路径内容由 Claude 生成，按 App 的真实界面截取。

## 基本信息

- 类别：Education（教育）。副类别可选 Reference 或不选。
- 价格：免费，无内购，无广告。
- 语言：德语、英语、简体中文。
- 版权行：`© 2026 运营方名称`
- 联系邮箱：与 `OPERATOR_EMAIL` 相同。

## Apple：App 隐私（App Privacy）

和 `mobile/ios/App/App/PrivacyInfo.xcprivacy` 保持一致。

| 数据类型 | 收集 | 与用户关联 | 用于跟踪 | 用途 |
|---|---|---|---|---|
| 联系信息 → 电子邮件地址 | 是 | 是 | 否 | App 功能 |
| 标识符 → 用户 ID | 是 | 是 | 否 | App 功能 |
| 用户内容 → 其他用户内容（AI 助教对话、反馈） | 是 | 是 | 否 | App 功能 |
| 使用数据 → 产品交互（练习和学习记录） | 是 | 是 | 否 | App 功能 |
| 其他全部类型（位置、联系人、健康、财务、诊断、广告数据等） | 否 | | | |

跟踪（ATT）：不跟踪。

## Apple：年龄分级

按 App Store Connect 当前问卷如实回答。所有暴力、恐怖、成人内容、赌博、酒精药物等都选「无」。不能无限制访问网页。没有用户之间的交流。
App 里有 AI 助教（自动生成的文字回答），如果问卷问到 AI 或聊天功能，如实选「有」，并在审核说明里写清楚安全措施。最终分级以问卷结果为准。

建议先不要放进「儿童」类别（Kids Category）。儿童类别不允许把数据发给第三方服务，而 AI 助教会把问题发给 AI 服务商。放在「教育」类别，App 仍然面向孩子，隐私说明和家长同意已经按儿童用户来做。

## Apple：审核说明（App Review Information）

```
Demo account (parent): review@DEINE-DOMAIN / <Passwort>
Parent PIN: <PIN>
The account already has one child profile ("Mia").

LernSelf is a learning app for children at German schools. A parent creates the
account, confirms they are an adult and sets a PIN. Children open their profile
from the start screen. The parent area (PIN) controls time limits and whether the
AI tutor and AI learning paths are switched on.

The AI tutor is labelled as AI, filters personal data (phone numbers, addresses)
before anything is sent to the AI service, and every AI answer and exercise can be
reported in the app ("Problem melden" / "Report a problem").
Account deletion: Parent area > Konto und Einstellungen > Konto löschen.
No purchases, no ads, no tracking.
```

## Google Play：数据安全（Data safety）

- 是否收集或分享用户数据：是（收集）
- 传输中加密：是（只用 HTTPS）
- 用户可以申请删除数据：是。App 内可删除；网页地址 `https://DEINE-DOMAIN/delete-account`
- 分享给第三方：否。AI 服务商代表运营方处理数据（服务提供商），按 Google 的定义不算「分享」。

收集的数据：

| 类别 → 类型 | 必需 | 用途 |
|---|---|---|
| 个人信息 → 电子邮件地址 | 是 | 账号管理、App 功能 |
| 个人信息 → 用户 ID | 是 | 账号管理、App 功能 |
| 应用活动 → 应用互动（练习记录） | 是 | App 功能 |
| 应用活动 → 其他用户生成的内容（AI 助教对话、反馈） | 否（可关闭 AI） | App 功能 |

不收集：位置、联系人、照片、音频、健康、财务、设备 ID、崩溃日志、广告 ID。

## Google Play：其他设置

- 应用访问权限：部分功能需要登录，填审核测试账号（同上）。
- 广告：不含广告。
- 内容分级（IARC）：类别选「参考、新闻或教育」。暴力、性、语言、受管制物品、赌博都选否。用户互动：用户之间不能交流、不分享位置；App 有 AI 生成的文字（如果问卷问到，如实选「是」）。预计 USK 0 / PEGI 3 / Everyone。
- 目标受众和内容：选 6-8、9-12、13-15、16-17 岁，以及 18 岁以上（家长）。因此适用「家庭政策」（Families Policy）：
  - 不用广告 SDK 和分析 SDK（App 里没有）
  - 不收集设备标识符（没有）
  - 隐私政策写明儿童数据（已写）
  - AI 内容可以在 App 内反馈（已做）
- 新闻应用：否。健康应用：否。金融功能：无。政府应用：否。
- 账号删除：App 内和网页都可以，填 `https://DEINE-DOMAIN/delete-account`。
- 隐私政策：`https://DEINE-DOMAIN/privacy`

## 发布后改截图

流程：本地启动服务（演示 AI 服务返回固定内容）→ 生成演示家庭 → Playwright 截原图 → 加标题合成各尺寸。脚本在 `tools/store-screens/`，在 Linux 或 macOS 上运行 `tools/store-screens/run.sh`。
