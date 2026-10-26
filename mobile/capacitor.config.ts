import type { CapacitorConfig } from "@capacitor/cli";

// appId 上架前换成你自己的反向域名，例如 de.deinefirma.lernself（上架后不能再改）
const config: CapacitorConfig = {
  appId: process.env.LERNSELF_APP_ID || "com.lernself.app",
  appName: "LernSelf",
  webDir: "../web/dist",
  android: {
    allowMixedContent: false,
    backgroundColor: "#fff6e6",
  },
  ios: {
    backgroundColor: "#fff6e6",
    contentInset: "never",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 800,
      backgroundColor: "#fff6e6",
      showSpinner: false,
    },
    StatusBar: {
      style: "LIGHT",
      backgroundColor: "#fff6e6",
      overlaysWebView: false,
    },
  },
};

export default config;
