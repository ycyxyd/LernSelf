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

## 上架

完整步骤见 [RELEASE.md](RELEASE.md)，商店文字、截图和问卷答案见 [STORE.md](STORE.md)。要点：

- **包名。** 默认 `com.lernself.app`，第一次上传后不能再改。Windows 打包脚本用 `-AppId` 换，GitHub 打包用变量 `LERNSELF_APP_ID`。
- **Android 签名。** Windows 上运行一次 `mobile\scripts\new-upload-key.ps1` 生成上传密钥，之后用 `mobile\scripts\release-android.ps1 -ApiBase https://你的域名` 打 AAB 和 APK。
- **iOS 签名。** GitHub Actions 的 `ios-release` 用 App Store Connect API 密钥自动签名并上传 TestFlight；有 Mac 时也可以在 Xcode 里 Archive。
- **服务器 CORS。** 服务器的 `LERNSELF_CORS` 要包含 `https://localhost`（Android）和 `capacitor://localhost`（iOS），`.env.example` 里已经写好。

## 已经做好的

- 图标、启动图（深蓝底白色 L 品牌标识，和 Claude Design 设计稿一致）
- 单词发音：App 里用系统语音（@capacitor-community/text-to-speech 插件），网页里用浏览器的语音朗读。设备没有装英语语音包时，发音按钮没有声音，需要在系统设置里下载英语语音
- Android 返回键：能后退就后退，在首页按返回退出
- 禁止明文 HTTP，关闭了 Android 云备份（避免登录令牌被备份到云端）
- App 里不注册 Service Worker，网页版才注册
- 「服务器设置」页面：可以在 App 里改服务器地址并测试连接
