# LernSelf 重构和改进计划

基于 [RELEASE-CHECKLIST.md](RELEASE-CHECKLIST.md) 对当前代码（2026-11-30，含会员和优惠码改动）的差距分析。
顺序按“先结构，再补缺，最后打磨”。每一步都是一个独立提交，测试通过才进下一步。

## 现状差距（按检查清单章节）

| 章节 | 状态 | 主要缺口 |
|---|---|---|
| 1 产品和体验 | 差 | 家长中心 10 个区块堆在一页；摸底入口藏在首页下方；学科只有数学和英语单词，界面没说明；新用户没有引导 |
| 2 法律合规 | 中 | Impressum、隐私说明有，但只在页脚小链接；缺 AGB、Widerrufsbelehrung、订阅条款、§ 312j/312k 按钮文字；缺处理记录和 DSFA 文档 |
| 3 安全 | 中 | scrypt、限流、CSP 已有；**没有找回密码**、没有邮箱验证、没有依赖漏洞扫描 |
| 4 运维 | 中 | 备份有，未做恢复演练；没有错误收集和可用性监控 |
| 5 测试 | 中 | 88 个后端测试、浏览器流程测试；未接进 CI；没有真机测试、无障碍测试 |
| 6 网站 | 中 | 缺 404 页、每页标题、Open Graph、sitemap |
| 7 Android | 中 | targetSdk 36 已满足；等服务器地址和封闭测试 |
| 8 iOS | 中 | 隐私清单有；未用 Xcode 26 实际构建过；WebView 套壳要防 4.2 拒审 |
| 9 发布 | 未开始 | |

## 阶段 R1：页面结构和导航（解决“都在一页上很乱”）

状态 2026-11-30：第 2、3、4、6 步完成（家长中心子页面、测评标签、测评中心、页面标题、404）。第 1、5、7 步待做。

单页应用不变，但每个功能有自己的 URL 和页面标题，看起来就是多个页面。

1. 统一布局组件：`AppShell`（孩子端）、`ParentShell`（家长端）、`PublicShell`（未登录和法律页），各自有页头、导航、页脚
2. 家长中心拆成子路由：
   - `/parent` 总览（孩子卡片 + 今日概况）
   - `/parent/child/:cid` 孩子概况
   - `/parent/child/:cid/progress` 学习进度和图表
   - `/parent/child/:cid/weak` 错题和薄弱点
   - `/parent/child/:cid/diagnosis` 摸底结果
   - `/parent/child/:cid/vocab` 单词
   - `/parent/child/:cid/paths` 学习路径
   - `/parent/child/:cid/settings` 规则（时长、题量、AI 开关）
   - `/parent/account` 账号、会员、导出、删除
   - 左侧导航（宽屏）/ 顶部标签（手机）
3. 孩子端底部导航加“测评”：今日、课程、测评、单词、我的
4. 新页面 `/learn/:cid/diagnose` 作为测评中心：列出每个科目的摸底状态、开始和重做按钮、历史结果
5. 公开页面独立：`/`（介绍页）、`/pricing`、`/imprint`、`/privacy`、`/terms`、`/withdrawal`、`/help`；页脚在所有页面显示
6. 每个路由设置 `document.title`；加 404 页
7. 浏览器后退、刷新、深链接逐页验证

## 阶段 R2：学科和内容说明

状态 2026-11-30：第 1、2 步完成（课程页“这里有什么”和其他科目入口）。

1. 首页和课程页明确显示当前学科：数学（1 至 6 年级题库）、英语单词、AI 学习路径（任意科目）
2. 课程页加“其他科目”入口，直接引导到 AI 学习路径（德语、Sachunterricht 等）
3. 首次登录引导：选年级 → 做数学摸底 → 看今日计划（3 步，可跳过）
4. 介绍页说明内容范围，不夸大

## 阶段 R3：账号和安全

1. 找回密码（邮件链接，30 分钟有效，一次性）；需要 SMTP 配置
2. 邮箱验证（注册后发确认邮件；未验证时可用但提示）
3. 修改密码、修改邮箱
4. 依赖扫描：`npm audit`、`pip-audit` 进 CI
5. 检查所有接口的权限（自动化测试：用 A 家庭令牌访问 B 家庭资源，必须 404/403）
6. 安全响应头补 `Referrer-Policy`、`Permissions-Policy`；`security.txt`

## 阶段 R4：收费合规（会员上线前必须完成）

1. AGB、订阅条款、Widerrufsbelehrung 页面（模板，律师审）
2. 订阅按钮文字“zahlungspflichtig abonnieren”；结账前确认页列出价格、周期、自动续费
3. 数字内容立即提供的同意勾选（§ 356 Abs. 5 BGB）
4. “Verträge hier kündigen”按钮（网页订阅）
5. App 内：iOS/Android 用商店内购，不显示 Stripe 链接（另行实现）
6. 价格页显示含税价或 Kleinunternehmer 说明

## 阶段 R5：运维和质量

1. GitHub Actions CI：类型检查、后端测试、前端构建、浏览器流程测试、依赖扫描
2. 错误收集：Sentry（欧盟区域）或 GlitchTip 自建；前后端都接；隐私说明更新
3. 可用性监控和告警
4. 备份恢复演练脚本 `deploy/restore.sh` + 文档
5. 数据库迁移版本号
6. 无障碍检查：axe 自动测试 + 键盘和读屏手动测试
7. Lighthouse 性能和 SEO 基线

## 阶段 R6：App 专项

1. 原生价值（防 Apple 4.2）：推送提醒（每日学习）、离线练习缓存、系统发音、触感反馈
2. 隐藏网页专属元素（Stripe、外部链接）在 App 中
3. Xcode 26 构建验证（GitHub Actions macOS 镜像）
4. 真机测试清单

## 不在本次范围

- 新学科的自有题库（另立项目）
- cn-math-taxonomy 授权（你负责沟通）
- 微信小程序（已独立完成）

## 执行规则

- 每步一个提交；提交前跑 `pytest`、`tsc`、`npm run build`
- 不删除现有功能；URL 改动保留旧地址跳转
- 每个阶段结束更新本文件状态和 RELEASE-CHECKLIST 状态表

## Entwicklung nach V-Modell (ab 2026-11-30)

Vorgehen, Module und Teststufen: [V-MODELL.md](V-MODELL.md). Stand:

| Modul | Stand |
|---|---|
| M1 Belohnungen (Server) | fertig: Regeln, Tabellen, API, 47 Tests |
| M2 Themes | fertig |
| M3 3D-Szenen, Figuren, Belohnungsanzeige | fertig (3D-Hintergrund lazy, Fallback, Reduced Motion; Figuren als SVG) |
| M4 Seiten und Navigation | fertig (Routentabelle getestet, Direktlinks, Neuladen, Zurück, 404, öffentliche Seiten) |
| M5 Konto | fertig (E-Mail-Bestätigung, Passwort zurücksetzen, Google-Anmeldung; siehe docs/ACCOUNT.md) |
| M3b Lernwelt 3D | fertig: Startseite des Kindes je Stufe als 3D-Welt nach den Entwürfen (Lerninsel, Expedition, Wissensnetz) mit echten Daten, Listenansicht als Ausweg, Systemtest `e2e/world.mjs` |
| M5b Mailversand | fertig: SMTP mit starttls/ssl/none, `mail-test`, Integrationstest mit echtem SMTP-Server, Anbieter und DNS in docs/MAIL.md |
| M6 Abo und Zahlung | fertig (Stripe-Webhook mit Schonfrist, Portal, Rabattcodes über Stripe, RevenueCat-Endpunkt; App-SDK offen, siehe docs/MEMBERSHIP.md) |
| M7 Liquid Glass (Glisse) | M7.1 fertig: glisse 1.0.2 fest, Hülle `web/src/ui`, Messung auf RTX 2070 Max-Q: Brechung 54 bis 56 fps, Milchglas 60 fps, daher Brechung an (schwache Geräte nur Milchglas). M7.2 fertig: Glasfarben je Stufe und Stil (`ui/glassTheme.ts`), 3D-Hintergrund als Glas-Hintergrund markiert. Weiter: M7.3 Rahmen (Sidebar, TabBar, Toolbar) |
