# 商用应用发布检查清单（Web + Android + iOS）

通用清单，适用于任何要在德国/欧盟商用发布的网站、安卓 App 和 iOS App。每个项目复制一份状态表（见文末），按项打勾。
标记：**[必须]** 法律或商店硬性要求，不做不能上线；**[应该]** 行业标准，缺了会出问题；**[可选]** 视产品而定。

版本：2026-11-30。商店规则和法律每年变，发布前到原始来源再核对一次（见“来源”）。本清单不是法律意见，法律部分请律师确认。

---

## 1. 产品和用户体验

- [必须] 每个主要功能有独立页面和 URL，浏览器“后退”行为正确，刷新不丢状态
- [必须] 新用户 30 秒内知道下一步做什么（引导、空状态有明确按钮）
- [必须] 所有主流程能走通，没有死路（每个页面都能回到首页）
- [应该] 导航层级不超过 3 层；长页面拆成子页面或标签页
- [应该] 加载中、空数据、出错、离线四种状态都有设计
- [应该] 表单有校验和清楚的错误提示，不丢输入
- [应该] 文案经过母语者校对，每种语言都完整（无漏翻、无占位符）
- [应该] 深色模式、横竖屏、小屏（360 px）和平板布局都检查过
- [可选] 可用性测试：至少 5 个目标用户完成核心任务

## 2. 法律和合规（德国 / 欧盟）

**网站和 App 都要有**
- [必须] Impressum（§ 5 DDG），从每一页两次点击内可达，App 内也要能打开
- [必须] Datenschutzerklärung（DSGVO 第 13、14 条），写明：负责人、目的、法律依据、接收方、第三国传输、保存期限、权利、投诉权
- [必须] 处理儿童数据：16 岁以下需家长同意（DSGVO 第 8 条），流程能证明是家长做的
- [必须] 与所有处理方签 AVV/DPA（第 28 条）：主机、邮件、支付、AI、分析、错误监控
- [必须] Verzeichnis von Verarbeitungstätigkeiten（第 30 条，处理记录）
- [应该] 涉及儿童或 AI 的处理做 DSFA/DPIA（第 35 条）
- [必须] Cookie/本地存储：非必要的需要事先同意（§ 25 TDDDG）；只用必要存储时不需要横幅，但隐私说明要写
- [必须] 账号删除：App 内可删，另有公开网页（Google Play 要求）
- [必须] 数据导出（第 20 条）和更正、删除的申请渠道

**收费时**
- [必须] AGB，订阅条款
- [必须] 下单按钮写“zahlungspflichtig bestellen”或同等明确文字（§ 312j BGB）
- [必须] 网页订阅有“Verträge hier kündigen”按钮（§ 312k BGB）
- [必须] Widerrufsbelehrung；数字内容立即提供时取得明确同意和确认（§ 356 Abs. 5 BGB）
- [必须] 价格含增值税标示（PAngV），Kleinunternehmer 要注明
- [必须] 营业登记、税务（增值税 OSS，商店代收时由商店处理）
- [必须] 无障碍：面向消费者的电子商务服务（含订阅购买）适用 BFSG（2025-06-28 起），微型企业（<10 人且营业额 ≤ 200 万欧元）的服务豁免；按 EN 301 549 / WCAG 2.1 AA 做

**AI 功能**
- [必须] 明确告知用户在和 AI 交互（欧盟 AI 法案第 50 条，2026-08-02 起）
- [必须] 遵守模型服务商的使用政策（面向未成年人有额外要求）
- [应该] AI 生成内容可以反馈和举报，有处理流程

**品牌**
- [应该] 商标检索（DPMA、EUIPO）；域名、社交账号名称占好
- [必须] 第三方代码、字体、图片、数据的许可清单（NOTICE），许可允许商用

## 3. 安全（OWASP ASVS 5.0 / MASVS 2）

- [必须] 全站 HTTPS，HSTS；证书自动续期
- [必须] 安全响应头：Content-Security-Policy、X-Content-Type-Options、Referrer-Policy、frame-ancestors
- [必须] 密码用 Argon2/bcrypt/scrypt 存储；登录、注册、找回密码限流
- [必须] 找回密码流程（邮件链接，有过期时间，一次有效）
- [必须] 会话令牌有过期和撤销；退出登录真正失效
- [必须] 每个接口做权限检查（不能通过改 ID 读别人的数据）
- [必须] 密钥不进 Git，不进前端和 App 包；生产密钥只在服务器
- [必须] 输入校验和输出转义；SQL 用参数化
- [必须] 依赖漏洞扫描（npm audit、pip-audit、Dependabot），发布前无高危
- [必须] 日志里没有密码、令牌、个人信息
- [应该] 邮箱验证
- [应该] 管理员和高权限操作有二次确认或二步验证
- [应该] App：证书校验不被关闭，不在设备上明文存敏感数据（用 Keychain/Keystore），release 包关闭调试
- [应该] 渗透测试或至少跑一次 OWASP ZAP 基线扫描
- [应该] security.txt 和漏洞报告渠道

## 4. 可靠性和运维（参考 Google SRE 发布检查）

- [必须] 自动备份，异地保存，**做过恢复演练**
- [必须] 健康检查接口和外部可用性监控（例如 Uptime Kuma、Better Stack）
- [必须] 错误收集（Sentry 或自建），前端、后端、App 都接
- [应该] 结构化日志，保留期限和隐私说明一致
- [应该] 有回滚办法：上一个版本能在 10 分钟内恢复
- [应该] 数据库迁移有版本号，可重复执行
- [应该] 压力测试：预期峰值的 3 倍
- [应该] 外部服务（AI、支付、邮件）出故障时有降级和超时
- [应该] 费用告警（云服务器、AI API）
- [应该] 运维手册：部署、回滚、恢复、轮换密钥

## 5. 质量和测试

- [必须] CI 在每次提交时跑：类型检查、单元测试、构建
- [必须] 核心流程端到端测试（注册、登录、核心功能、付费、删除账号）
- [必须] 真机测试：至少 2 台安卓（旧 + 新）、1 台 iPhone、1 台平板
- [应该] 浏览器：Chrome、Safari、Firefox、Edge 最新两版
- [应该] 无障碍：键盘操作、读屏（VoiceOver、TalkBack）、对比度、字号放大 200%
- [应该] 性能：Core Web Vitals 达标（LCP < 2.5 s、INP < 200 ms、CLS < 0.1）；App 冷启动 < 2 s
- [应该] 弱网和离线测试
- [应该] 内容校对（题目、翻译）由专业人员抽查

## 6. 网站（Web / PWA）

- [必须] 每页有 title、description、正确语言属性 lang
- [必须] 404 页面
- [应该] Open Graph 图片和标题（分享时好看）
- [应该] sitemap.xml、robots.txt；登录后的页面 noindex
- [应该] favicon、manifest、离线页
- [应该] 着陆页说明产品、价格、联系方式，链接到商店

## 7. Android / Google Play

- [必须] targetSdk 36（2026-08-31 起新应用和更新）
- [必须] AAB 签名，开启 Play App Signing；上传密钥备份
- [必须] 新个人开发者账号：封闭测试（12 名测试者，14 天）后才能申请正式发布
- [必须] Data safety 表单与实际一致
- [必须] 内容分级问卷；目标受众和内容；含儿童时遵守 Families Policy（无不合规广告/分析 SDK）
- [必须] 隐私政策 URL、账号删除 URL
- [必须] 应用访问权限：审核测试账号
- [必须] 生成式 AI：App 内可举报 AI 内容
- [必须] 商店图：图标 512、宣传图 1024×500、手机截图、平板截图
- [应该] 只申请必要权限；release 包混淆（R8）
- [应该] Android vitals：崩溃率 < 1.09%，ANR < 0.47%

## 8. iOS / App Store

- [必须] 用 iOS 26 SDK（Xcode 26）构建（2026-04-28 起）
- [必须] 隐私清单 PrivacyInfo.xcprivacy；App 隐私“营养标签”与实际一致
- [必须] App 内删除账号（审核指南 5.1.1(v)）
- [必须] 用了第三方登录时同时提供 Sign in with Apple 或同等选项（4.8）
- [必须] App 内卖数字内容用 In-App Purchase（3.1.1）；订阅页写清价格、周期、自动续费、取消方式，有恢复购买
- [必须] 年龄分级问卷（新分级 4+/9+/13+/16+/18+）
- [必须] 儿童类目（Kids Category）不能有第三方分析和广告；不选儿童类目也要遵守儿童隐私
- [必须] 审核说明 + 测试账号；所有功能审核时可用
- [必须] 截图：iPhone 6.9 寸、iPad 13 寸（如支持 iPad）
- [必须] 加密出口声明
- [应该] TestFlight 外部测试一轮
- [应该] 套壳 WebView 类应用要有原生价值（4.2 最低功能），否则可能被拒

## 9. 发布当天和之后

- [必须] 发布前冻结代码，打标签（git tag），记录版本号
- [必须] 支持邮箱有人看；常见问题页
- [应该] 分阶段发布（Play 分阶段、App Store 分阶段 7 天）
- [应该] 第一周每天看崩溃、错误、反馈、费用
- [应该] 版本更新说明三语
- [应该] 评分提示（系统 API，不诱导好评）

---

## 10. 商业流程（账号、邮件、支付、优惠码）

原则：用成熟服务和库，不自己写支付、令牌、催款。版本和许可在接入时核对。

### 10.1 账号
- [必须] 注册 + 邮箱验证（双重确认，DSGVO）；验证链接一次性、有过期时间。库：fastapi-users
- [必须] 密码重置：令牌一次性、短有效期，重置后旧会话失效；响应不泄露邮箱是否存在
- [必须] Google 登录（仅家长）。库：httpx-oauth（经 fastapi-users）或 Authlib。state 校验、只信任已验证邮箱
- [必须] iOS 提供第三方登录时同时提供 Sign in with Apple（App Store 4.8）
- [不做] X、Facebook 登录和分享按钮（儿童 App 不加追踪 SDK）
- [应该] 同一邮箱的密码账号和 Google 账号合并规则写清楚并有测试
- [应该] 删除账号入口（邮件确认），数据按期限删除

### 10.2 邮件
- [必须] 事务邮件走服务商（Resend、Postmark 或 Amazon SES 欧盟区），不自建 SMTP
- [必须] 域名 SPF、DKIM、DMARC 通过
- [必须] 模板三语（de/en/zh）：验证、重置、欢迎、收据、扣款失败、订阅将到期、已退订、账号删除
- [必须] 营销邮件和事务邮件分开；营销需明确同意并带退订链接
- [应该] 邮件发送失败有重试和日志，不阻塞请求

### 10.3 支付和订阅（Stripe）
- [必须] Stripe Checkout + 签名 Webhook；Webhook 幂等（事件 ID 去重）
- [必须] 会员状态只由 Webhook 更新，客户端不能自报
- [必须] 欠款和重试用 Stripe Billing 的 Smart Retries 和失败通知；本地只处理 `invoice.payment_failed`、`customer.subscription.updated/deleted`
- [必须] 订阅管理、改卡、退订用 Stripe Customer Portal
- [必须] 德国退订按钮（§ 312k BGB）：订阅页有两步以内的退订入口
- [必须] 价格含税显示，撤回权说明和确认（§ 312j、§ 356 BGB）
- [应该] Stripe Tax（欧盟 OSS）、发票和收据由 Stripe 生成
- [应该] 支付方式含 SEPA 直接借记（核对 Stripe 当前支持情况）
- [必须] 测试模式全流程：成功、失败、欠款、退订、重新订阅、退款

### 10.4 优惠码
- [必须] 用 Stripe Coupons + Promotion Codes，不自写金额逻辑
- [必须] 规则覆盖：百分比或金额、once/repeating/forever、最大兑换次数、过期、仅首单、指定客户、最低消费
- [必须] Checkout 开启 `allow_promotion_codes`
- [必须] 无效、过期、用完的码给出清楚的三语提示
- [应该] 渠道码：一个 Coupon 对应多个 Promotion Code，便于统计
- [应该] 旧自写码迁移完成后删除旧逻辑
- 已知限制（Stripe 文档）：最低消费只检查首次付款；码到期或用完后永久失效；永久券过期后已领取者仍有折扣

### 10.5 手机内购
- [必须] iOS 和 Android 的数字内容订阅走商店内购。统一用 RevenueCat，Webhook 更新会员状态
- [必须] 应用内说明不引导到网页支付（按商店规则）
- [应该] Apple Offer Codes 和 Google 促销码的用法单独核对

### 10.6 社交媒体
- [不做] App 内不放社交 SDK 和分享追踪
- [应该] 运营发帖在 App 外，用 Postiz 或 Buffer 之类工具

**来源**
- Stripe 优惠码: https://docs.stripe.com/billing/subscriptions/coupons
- fastapi-users: https://github.com/fastapi-users/fastapi-users
- httpx-oauth: https://github.com/frankie567/httpx-oauth
- RevenueCat: https://www.revenuecat.com/docs/
- Apple 4.8: https://developer.apple.com/app-store/review/guidelines/#sign-in-with-apple

---

## 来源

- Apple App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- Apple SDK 要求: https://developer.apple.com/news/upcoming-requirements/
- Google Play 开发者政策中心: https://play.google.com/about/developer-content-policy/
- Google Play 目标 API: https://developer.android.com/google/play/requirements/target-sdk
- Google Play 应用发布检查: https://developer.android.com/distribute/best-practices/launch/launch-checklist
- OWASP ASVS: https://owasp.org/www-project-application-security-verification-standard/
- OWASP MASVS: https://mas.owasp.org/MASVS/
- OWASP Top 10: https://owasp.org/www-project-top-ten/
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- Google SRE 发布协调检查表: https://sre.google/sre-book/launch-checklist/
- web.dev Core Web Vitals: https://web.dev/articles/vitals
- DSGVO: https://eur-lex.europa.eu/eli/reg/2016/679/oj
- § 5 DDG（Impressum）: https://www.gesetze-im-internet.de/ddg/__5.html
- § 25 TDDDG: https://www.gesetze-im-internet.de/ttdsg/__25.html
- § 312j / § 312k / § 356 BGB: https://www.gesetze-im-internet.de/bgb/
- BFSG（IHK 说明）: https://www.e-recht24.de/ecommerce/13236-barrierefreiheitsstaerkungsgesetz.html
- 欧盟 AI 法案: https://eur-lex.europa.eu/eli/reg/2024/1689/oj

---

## 项目状态表（复制到每个项目的文档里）

| 章节 | 状态 | 缺口 | 负责人 |
|---|---|---|---|
| 1 产品和体验 | | | |
| 2 法律合规 | | | |
| 3 安全 | | | |
| 4 运维 | | | |
| 5 测试 | | | |
| 6 网站 | | | |
| 10 商业流程 | | | |
| 7 Android | | | |
| 8 iOS | | | |
| 9 发布 | | | |
