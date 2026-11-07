# App（Android / iOS）

App 用 Capacitor 把 `web/` 的界面装进原生外壳，和网页版是同一套代码。App 需要连到一台部署好的 LernSelf 服务器（见 [DEPLOY.md](DEPLOY.md)）。

## 三种拿到 App 的方式

1. **直接安装网页版（最快）。** 手机浏览器打开你的网站，Android 选「添加到主屏幕」或「安装应用」，iPhone 在 Safari 里选「共享 → 添加到主屏幕」。全屏运行，有图标，不用上架。
2. **GitHub 自动打包 APK。** 把仓库推到 GitHub，在 Settings → Secrets and variables → Actions → Variables 里设置 `LERNSELF_API_BASE`（服务器地址），然后在 Actions 里运行「App」工作流。完成后在运行记录的 Artifacts 里下载 `lernself-debug-apk`，可以直接装到 Android 手机上测试。同一个工作流还会做一次 iOS 模拟器构建，确认工程能编译。
3. **本机打包。**

```bash
cd web && npm install
cd ../mobile && npm install

# 打包时写死服务器地址（也可以不写，第一次打开 App 时在「服务器设置」里填）
export VITE_API_BASE=https://learn.example.de

npm run android     # 构建网页、同步到 Android 工程，打开 Android Studio
npm run ios         # 同上，打开 Xcode（需要 macOS）
npm run apk:debug   # 不开 Android Studio，直接出 debug APK（需要 Android SDK）
```

## 上架前要改的

- **包名。** 默认 `com.lernself.app`。换成你自己的反向域名（例如 `de.deinefirma.lernself`）：Android 设置环境变量 `LERNSELF_APP_ID` 或改 `mobile/android/app/build.gradle`；iOS 在 Xcode 的 Signing & Capabilities 里改 Bundle Identifier。上架后不能再改。
- **Android 签名。** 生成密钥库（`keytool -genkey -v -keystore release.jks -alias lernself -keyalg RSA -keysize 2048 -validity 10000`），妥善备份。GitHub 打包时把它 base64 后存成 `ANDROID_KEYSTORE_BASE64`，再加 `ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` 三个 Secret，工作流会额外产出给 Google Play 用的 `.aab`。
- **iOS 签名。** 需要付费的 Apple 开发者账号，在 Xcode 里选团队、Archive、上传到 App Store Connect。
- **服务器 CORS。** 服务器的 `LERNSELF_CORS` 要包含 `https://localhost`（Android）和 `capacitor://localhost`（iOS），`.env.example` 里已经写好。

## 儿童类应用的商店要求

- Google Play：在 Play Console 的「目标受众和内容」里选儿童年龄段，就要遵守「家庭」政策；填写数据安全表单（LernSelf 收集：家长邮箱、孩子昵称、学习记录、AI 对话；不收集位置、通讯录、设备 ID；不和第三方共享，除了家长打开 AI 辅导时发给模型服务的提问）。
- App Store：选「儿童」类目时，不能有第三方广告和统计，外部链接要放在家长门后面。LernSelf 没有统计和广告 SDK；App 里「关于与许可」的外部链接只有输入家长 PIN 后才能点开。
- 两边都要提供隐私政策网址：用你网站上的 `/privacy` 页面（先请律师审核德语版本）。

## 已经做好的

- 图标、启动图（深蓝底白色 L 品牌标识，和 Claude Design 设计稿一致）
- 单词发音：App 里用系统语音（@capacitor-community/text-to-speech 插件），网页里用浏览器的语音朗读。设备没有装英语语音包时，发音按钮没有声音，需要在系统设置里下载英语语音
- Android 返回键：能后退就后退，在首页按返回退出
- 禁止明文 HTTP，关闭了 Android 云备份（避免登录令牌被备份到云端）
- App 里不注册 Service Worker，网页版才注册
- 「服务器设置」页面：可以在 App 里改服务器地址并测试连接
