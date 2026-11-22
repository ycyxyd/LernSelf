# 发布清单（App Store 和 Google Play）

第一版免费上架，不带会员和支付。收费以后再做：Open SaaS 做官网和网页收费，App 里接苹果和谷歌的应用内购买（商店规定 App 里卖数字内容必须用它们的支付）。

以下法律相关内容只是技术上的整理，我不是律师，上线前请找律师或数据保护顾问看一遍。

## 已经做好的

| 部分 | 状态 |
|---|---|
| 后端 | FastAPI + SQLite，多家庭账号，家长 PIN，孩子档案，导出和删除账号 |
| 内容 | 自带 1 至 6 年级数学 321 道题（三语讲解，测试逐题检查），英语单词 1411 个；其他科目和年级靠 AI 学习路径 |
| AI | Claude API（`TUTOR_BACKEND=anthropic`），助教用 claude-haiku-5-5，学习路径用 claude-sonnet-5-5 |
| 上架要求的功能 | App 内反馈 AI 内容和题目错误（Google Play AI 内容政策）、App 内删除账号、公开删除页面 `/delete-account`、家长确认已成年、外部链接要家长 PIN |
| 商店版 | 打包时写死服务器地址，App 里不显示服务器设置 |
| 安卓 | 签名脚本、上传密钥、AAB 和 APK 已在本机打出（测试包，没有服务器地址） |
| iOS | 隐私清单 PrivacyInfo.xcprivacy、三种语言声明、加密出口声明、GitHub Actions 签名并上传 TestFlight 的流程 |
| 微信小程序（中文版） | `editions/cn/miniprogram`：免费、无广告、数据只存手机，发布步骤见那里的 README |
| 商店资料 | `store/listing.json` 三语文字，`store/images/` 各尺寸截图和 Play 宣传图，问卷答案见 `docs/STORE.md` |

## 需要你亲自做的

### 1. 运营主体和法律

- 决定用谁的名义发布（个人还是公司）。苹果用公司名义需要 D-U-N-S 编号。卖 App 一般需要 Gewerbeanmeldung，请和税务顾问确认。
- 查一下「LernSelf」能不能用作商标（DPMA / EUIPO 检索）。
- 服务器 `.env` 里填 `OPERATOR_NAME`、`OPERATOR_ADDRESS`、`OPERATOR_EMAIL`，这三项显示在 Impressum 和隐私说明里。
- 隐私说明（`/privacy`）是模板，请律师审核，尤其是：孩子数据（DSGVO 第 8 条，由家长同意）、AI 服务在欧盟以外处理数据的依据、保存期限。
- 签数据处理协议（AVV/DPA）：服务器商（例如 Hetzner）和 Anthropic（Commercial Terms 里包含 DPA）。
- Anthropic 对面向未成年人的产品有额外要求（AI 身份披露、安全措施、家长同意）。现有实现：助教标为 AI、隐私过滤、情绪求助提示、内容反馈、家长开关。上线前再对照 Anthropic 当前的 Usage Policy 核对一次。

### 2. 服务器（App 必须连它才能用）

1. 租一台欧盟的服务器（例如 Hetzner 德国机房，Ubuntu，2 核 4 GB 足够起步），买一个域名，把域名 A 记录指向服务器 IP。
2. 把项目放到服务器上（`git clone` 你的私有仓库），然后运行：
   ```
   sudo bash deploy/setup-server.sh
   ```
   脚本会安装 Docker、问域名、运营方信息和 Claude API 密钥、生成 `.env`、启动服务（自动申请 HTTPS 证书）、设置每天 3:30 自动备份。
3. 打开 `https://你的域名/welcome` 注册一个测试家庭，试一遍。备份文件在 `deploy/data/lernself/backups`，请定期再拷到另一台机器。

### 3. Claude API

- Claude 订阅（Pro/Max）不能给 App 用。要在 https://console.anthropic.com 单独开 API 账号、充值、创建密钥，按用量计费。
- 在 Console 里设置每月花费上限。
- 密钥只写在服务器的 `deploy/.env`，不要放进 App 或 Git。

### 4. 商店账号

- Apple Developer Program：99 美元/年。
- Google Play Console：一次性 25 美元。新的个人开发者账号在正式发布前，要先做一轮封闭测试（目前要求是 12 名测试者连续 14 天，以 Play Console 里显示的要求为准）。

### 5. 安卓上架

在你电脑上（PowerShell，项目根目录）：
```
.\mobile\scripts\release-android.ps1 -ApiBase https://你的域名 -VersionName 1.0.0 -VersionCode 1
```
输出在 `release\android\`。之后每次上传 `-VersionCode` 加 1。

- 上传密钥在 `D:\testProejekt\lernself-signing\`，请备份到密码管理器和另一处。丢失后可以在 Play Console 申请重置，但很麻烦。
- 包名是 `com.lernself.app`。第一次上传后不能改；想换就在第一次打包时加 `-AppId 你的包名`。
- Play Console：创建应用，开启 Play App Signing，上传 AAB 到封闭测试轨道，按 `docs/STORE.md` 填商店信息、数据安全、内容分级、目标受众、应用访问（审核用的测试账号）。

### 6. iOS 上架

iOS 只能在 Mac 上编译。没有 Mac 时用 GitHub Actions：

1. 在 App Store Connect 创建 App，Bundle ID `com.lernself.app`（和安卓一致）。
2. 在 App Store Connect → 用户和访问 → 集成 → App Store Connect API 创建密钥（角色 Admin），下载 .p8。
3. 把项目推到一个私有 GitHub 仓库，在仓库设置里填：
   - Variables：`LERNSELF_API_BASE`（https://你的域名）、可选 `LERNSELF_VERSION_NAME`
   - Secrets：`APPLE_TEAM_ID`、`ASC_KEY_ID`、`ASC_ISSUER_ID`、`ASC_KEY_P8_BASE64`（.p8 文件做 base64）
4. 在 Actions 里运行「App builds」，`ios-release` 会签名并上传到 TestFlight，IPA 也会作为构建产物保存。
5. 在 TestFlight 装到 iPhone 上试，然后按 `docs/STORE.md` 填资料并提交审核。

### 7. 审核用的测试账号

在服务器上运行（会建好家庭、家长 PIN 和一个孩子档案 Mia）：
```
docker compose exec lernself python -m lernself review-account review@你的域名 <密码> <4 位 PIN>
```
账号、密码和 PIN 写进两边商店的审核说明（模板见 `docs/STORE.md`）。

## 上线以后

- `docker compose exec lernself python -m lernself reports` 查看 App 里的反馈，处理完用 `python -m lernself reports close <id>` 关闭。Google Play 要求认真处理 AI 内容的反馈。
- 定期看服务器日志和 Claude API 用量。
- 新版本：改 `-VersionName`，`-VersionCode` 加 1。
